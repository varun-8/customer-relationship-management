const { app, BrowserWindow, Menu, shell, dialog, powerMonitor, powerSaveBlocker } = require('electron');
const { whoIsOnPort, keepPcAwake, warnIfBlocked } = require('./phoneConnection.cjs');
const { resolveResourceProfile } = require('./resourceProfile.cjs');
const os = require('os');
const path = require('path');
const fs = require('fs');
const http = require('http');
const net = require('net');
const { spawn, exec } = require('child_process');

// ---- Resource profile -------------------------------------------------------------------------------------
// Priority: 1) VASANTHAM_LOW_END env var   2) installer / Settings choice (resource-profile.json)   3) auto RAM/CPU.
// Lite mode trims memory ceilings, caches, DB connections & animations without removing ANY CRM feature.
let RESOURCE_PROFILE = resolveResourceProfile(null);
try {
  RESOURCE_PROFILE = resolveResourceProfile(app.getPath('userData'));
} catch (e) {}
const TOTAL_MEM_GB = RESOURCE_PROFILE.totalMemGB;
const CPU_CORES = RESOURCE_PROFILE.cpuCores;
const LOW_END = RESOURCE_PROFILE.isLite;
process.env.VASANTHAM_LOW_END = LOW_END ? '1' : '0';
process.env.VASANTHAM_RESOURCE_SOURCE = RESOURCE_PROFILE.source;
process.env.UV_THREADPOOL_SIZE = process.env.UV_THREADPOOL_SIZE || RESOURCE_PROFILE.threadPoolSize;

// Disable hardware acceleration to eliminate Windows GPU crashes & shader disk-cache locking
app.disableHardwareAcceleration();

// Chromium switches to prevent Windows cache conflicts & GPU disk cache locking
app.commandLine.appendSwitch('disable-gpu-shader-disk-cache');
app.commandLine.appendSwitch('disk-cache-size', String(RESOURCE_PROFILE.diskCacheBytes));
app.commandLine.appendSwitch('media-cache-size', String(RESOURCE_PROFILE.mediaCacheBytes));

// ---- Low RAM / low CPU tuning ----
// Cap V8 heap per renderer, drop features this CRM never uses, and avoid extra helper processes.
app.commandLine.appendSwitch(
  'js-flags',
  `--max-old-space-size=${RESOURCE_PROFILE.rendererHeapMb} --max-semi-space-size=${RESOURCE_PROFILE.semiSpaceMb}`
);
app.commandLine.appendSwitch('disable-extensions');
app.commandLine.appendSwitch('disable-breakpad');
app.commandLine.appendSwitch('disable-hang-monitor');
app.commandLine.appendSwitch('disable-spell-checking');
if (LOW_END) {
  app.commandLine.appendSwitch('force-prefers-reduced-motion'); // CSS then disables animations/transitions/blurs
  app.commandLine.appendSwitch('disable-smooth-scrolling');
  app.commandLine.appendSwitch('disable-software-rasterizer');
  app.commandLine.appendSwitch('renderer-process-limit', '1');
}
app.commandLine.appendSwitch(
  'disable-features',
  'Translate,MediaRouter,OptimizationHints,AutofillServerCommunication,CalculateNativeWinOcclusion,InterestFeedContentSuggestions'
);
app.commandLine.appendSwitch('disable-background-networking');
app.commandLine.appendSwitch('disable-component-update');
app.commandLine.appendSwitch('disable-sync');
app.commandLine.appendSwitch('disable-default-apps');
app.commandLine.appendSwitch('no-pings');

// Single Instance Lock: Prevent multiple Electron instances from colliding on cache files
const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
}

let mainWindow = null;
let mongoProcess = null;
let backendProcess = null;
let isQuitting = false;

// Persistent non-blocking log writer (avoids statSync/appendFileSync stalls on slow HDDs)
let logDirReady = false;
let logWriteCount = 0;
let logQueue = [];
let logFlushing = false;
let cachedLogFile = null;

function getLogFile(checkRotate = false) {
  if (!cachedLogFile) {
    const logDir = path.join(app.getPath('userData'), 'logs');
    cachedLogFile = path.join(logDir, 'app.log');
  }
  if (!logDirReady) {
    const logDir = path.dirname(cachedLogFile);
    if (!fs.existsSync(logDir)) {
      fs.mkdirSync(logDir, { recursive: true });
    }
    logDirReady = true;
  }
  // Keep the log small: check size periodically and rotate once past 2 MB (one previous file kept)
  if (checkRotate) {
    try {
      if (fs.existsSync(cachedLogFile) && fs.statSync(cachedLogFile).size > 2 * 1024 * 1024) {
        fs.renameSync(cachedLogFile, `${cachedLogFile}.1`);
      }
    } catch (e) {}
  }
  return cachedLogFile;
}

function flushLogQueue() {
  if (logFlushing || logQueue.length === 0) return;
  logFlushing = true;
  const chunk = logQueue.join('');
  logQueue = [];
  const checkRotate = logWriteCount === 0 || logWriteCount >= 100;
  logWriteCount = checkRotate ? 1 : logWriteCount + 1;
  let file;
  try {
    file = getLogFile(checkRotate);
  } catch (e) {
    logFlushing = false;
    return;
  }
  fs.appendFile(file, chunk, (err) => {
    logFlushing = false;
    if (!err && logQueue.length > 0) flushLogQueue();
  });
}

function log(...args) {
  const msg = `[${new Date().toISOString()}] ${args.map((a) => (typeof a === 'object' ? JSON.stringify(a) : String(a))).join(' ')}`;
  console.log(msg);
  if (logQueue.length < 500) {
    logQueue.push(msg + '\n');
    flushLogQueue();
  }
}

process.on('uncaughtException', (err) => {
  log('💥 [Uncaught Exception in Main Process]:', err ? err.stack || err : 'Unknown error');
});
process.on('unhandledRejection', (reason) => {
  log('💥 [Unhandled Rejection in Main Process]:', reason ? reason.stack || reason : 'Unknown reason');
});

// Helper to check if a TCP port is open / listening
function isPortOpen(port, host = '127.0.0.1', timeoutMs = 1200) {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    socket.setTimeout(timeoutMs);
    socket.on('connect', () => {
      socket.destroy();
      resolve(true);
    });
    socket.on('timeout', () => {
      socket.destroy();
      resolve(false);
    });
    socket.on('error', () => {
      socket.destroy();
      resolve(false);
    });
    socket.connect(port, host);
  });
}

// Helper to wait until an HTTP endpoint is online
function waitForUrl(url, timeoutMs = 30000) {
  const startTime = Date.now();
  return new Promise((resolve, reject) => {
    const check = () => {
      const req = http.get(url, (res) => {
        res.resume(); // drain response so socket can be reused/closed promptly
        if (res.statusCode) {
          resolve(true);
        } else {
          retry();
        }
      });
      req.on('error', () => retry());
      req.setTimeout(1200, () => {
        req.destroy();
        retry();
      });
    };
    const retry = () => {
      if (Date.now() - startTime > timeoutMs) {
        reject(new Error(`Timeout waiting for ${url}`));
      } else {
        setTimeout(check, 150);
      }
    };
    check();
  });
}

// 1. Auto-Start Bundled MongoDB 6.0 Server
async function startBundledMongoDB() {
  const isMongoRunning = await isPortOpen(27017);
  if (isMongoRunning) {
    log('✅ [MongoDB] Port 27017 is already active. Using running MongoDB instance.');
    return;
  }

  // Candidate paths for mongod.exe
  const candidatePaths = app.isPackaged
    ? [
        path.join(process.resourcesPath, 'mongodb', 'mongod.exe'),
        path.join(process.resourcesPath, 'backend', 'bin', 'mongodb', 'mongod.exe'),
        path.join(process.resourcesPath, 'backend', 'bin', 'mongod.exe'),
        path.join(app.getAppPath(), '..', 'mongodb', 'mongod.exe'),
        path.join(app.getAppPath(), 'mongodb', 'mongod.exe'),
      ]
    : [
        path.resolve(__dirname, '../../backend/bin/mongodb/mongod.exe'),
        path.resolve(__dirname, '../backend/bin/mongodb/mongod.exe'),
        path.resolve(__dirname, '../../backend/bin/mongod.exe'),
      ];

  const mongodPath = candidatePaths.find((p) => fs.existsSync(p));

  if (!mongodPath) {
    log('⚠️ [MongoDB Notice] mongod.exe binary not found. Searched paths:', candidatePaths);
    return;
  }

  // Create persistent data directory in Windows AppData
  const dbDataDir = path.join(app.getPath('userData'), 'mongodb_data');
  if (!fs.existsSync(dbDataDir)) {
    fs.mkdirSync(dbDataDir, { recursive: true });
  }

  // Clean stale lock file if mongod is not running
  const lockFile = path.join(dbDataDir, 'mongod.lock');
  if (fs.existsSync(lockFile)) {
    try {
      const stats = fs.statSync(lockFile);
      if (stats.size === 0) {
        fs.unlinkSync(lockFile);
        log('🧹 [MongoDB] Cleaned stale 0-byte mongod.lock file.');
      }
    } catch (e) {}
  }

  log(`🍃 [MongoDB 6.0] Spawning bundled MongoDB binary from: ${mongodPath}`);
  log(`   Database Storage Path: ${dbDataDir}`);

  const spawnMongod = (repair = false) => {
    const args = repair
      ? ['--dbpath', dbDataDir, '--repair']
      : [
          '--dbpath', dbDataDir,
          '--port', '27017',
          '--bind_ip', '127.0.0.1',
          // Default WiredTiger cache = 50% of system RAM; a showroom CRM needs a tiny fraction
          '--wiredTigerCacheSizeGB', '0.25',
          '--wiredTigerCollectionBlockCompressor', 'zstd',
          '--setParameter', 'diagnosticDataCollectionEnabled=false',
          '--slowms', RESOURCE_PROFILE.mongoSlowMs,
          '--syncdelay', '60',
          '--maxConns', RESOURCE_PROFILE.mongoMaxConns, // tighter cap in Lite Mode
          '--quiet',
        ];

    const proc = spawn(mongodPath, args, {
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    if (proc.stdout) {
      proc.stdout.on('data', (d) => {
        const str = d.toString().trim();
        if (str) log(`[mongod] ${str}`);
      });
    }
    if (proc.stderr) {
      proc.stderr.on('data', (d) => {
        const str = d.toString().trim();
        if (str) log(`[mongod stderr] ${str}`);
      });
    }
    return proc;
  };

  try {
    mongoProcess = spawnMongod(false);

    mongoProcess.on('error', (err) => {
      log('❌ [MongoDB Error] Failed to launch mongod.exe:', err.message);
    });

    mongoProcess.on('exit', async (code) => {
      log(`⚠️ [MongoDB] Process exited with code ${code}`);
      if (isQuitting) return;
      // Code 100 or non-zero indicates dirty shutdown or lock issue
      if (code !== 0 && !(await isPortOpen(27017))) {
        log('🔧 [MongoDB] Running auto-repair on database (--repair)...');
        const repairProc = spawnMongod(true);
        repairProc.on('error', (rErr) => log('❌ [MongoDB Repair Error]', rErr.message));
        repairProc.on('exit', (rCode) => {
          if (isQuitting) return;
          log(`🔧 [MongoDB] Repair completed with code ${rCode}. Restarting MongoDB...`);
          mongoProcess = spawnMongod(false);
        });
      }
    });

    // Wait for MongoDB port to become active (up to 20 seconds)
    for (let i = 0; i < 120; i++) {
      const active = await isPortOpen(27017);
      if (active) {
        log('🎉 [MongoDB 6.0] Server started and listening on port 27017!');
        break;
      }
      await new Promise((r) => setTimeout(r, 150));
    }
  } catch (err) {
    log('❌ [MongoDB Exception]', err.message);
  }
}

// ---- Windows Firewall: let phones on the same Wi-Fi reach the CRM server (TCP 5000) -------------------------
// Adding a firewall rule needs administrator rights, which a normally-installed app does not have, so a plain
// `netsh add rule` silently fails and the phone can never connect. Instead we ask ONCE, explain why, and then
// request elevation (Windows shows its standard UAC prompt). The rule only allows the local subnet.
const FIREWALL_RULE = 'Vasantham CRM (mobile access)';
const BACKEND_PORT = 5000;

function firewallRuleExists() {
  return new Promise((resolve) => {
    exec(`netsh advfirewall firewall show rule name="${FIREWALL_RULE}"`, { windowsHide: true }, (err, stdout) => {
      resolve(!err && typeof stdout === 'string' && stdout.includes(FIREWALL_RULE));
    });
  });
}

function addFirewallRuleElevated() {
  return new Promise((resolve) => {
    const netshArgs =
      `advfirewall firewall add rule name="${FIREWALL_RULE}" dir=in action=allow protocol=TCP ` +
      `localport=${BACKEND_PORT} profile=any remoteip=localsubnet`;
    const ps = `Start-Process -FilePath netsh -ArgumentList '${netshArgs}' -Verb RunAs -WindowStyle Hidden -Wait`;
    const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], { windowsHide: true });
    child.on('error', () => resolve(false));
    child.on('exit', () => resolve(true));
  });
}

async function ensureFirewallAccess() {
  if (process.platform !== 'win32' || process.env.VASANTHAM_SKIP_FIREWALL === '1') return;
  try {
    if (await firewallRuleExists()) return;

    // Do not nag: after a "Not now" / UAC refusal, ask again only after 7 days
    const stateFile = path.join(app.getPath('userData'), 'firewall-state.json');
    let state = {};
    try { state = JSON.parse(fs.readFileSync(stateFile, 'utf8')); } catch (e) {}
    if (state.declinedAt && Date.now() - state.declinedAt < 7 * 24 * 3600 * 1000) {
      log('🛡️ [Firewall] Mobile access rule missing (user declined recently). Phones may not be able to connect.');
      return;
    }

    const { response } = await dialog.showMessageBox(mainWindow || undefined, {
      type: 'question',
      title: 'Allow mobile app connection',
      message: 'Allow the Vasantham CRM mobile app to connect to this PC?',
      detail:
        'To let phones on the same Wi-Fi network reach this CRM, Windows Firewall needs a rule for port 5000 ' +
        '(local network only). Windows will ask for administrator approval once. ' +
        'If you skip this, the desktop app still works but the mobile app will not be able to connect.',
      buttons: ['Allow', 'Not now'],
      defaultId: 0,
      cancelId: 1,
      noLink: true,
    });

    if (response !== 0) {
      fs.writeFileSync(stateFile, JSON.stringify({ declinedAt: Date.now() }));
      return;
    }

    await addFirewallRuleElevated();
    const ok = await firewallRuleExists();
    log(ok ? '🛡️ [Firewall] Mobile access rule created.' : '⚠️ [Firewall] Rule was not created (permission refused?).');
    fs.writeFileSync(stateFile, JSON.stringify(ok ? {} : { declinedAt: Date.now() }));
  } catch (e) {
    log('⚠️ [Firewall] Could not configure firewall:', e.message);
  }
}

// 2. Auto-Start Express Backend Server
async function startEmbeddedBackend() {
  const isBackendRunning = await isPortOpen(5000);
  if (isBackendRunning) {
    if ((await whoIsOnPort(BACKEND_PORT)) === 'crm') {
      log('✅ [Backend] API server is already active on http://127.0.0.1:5000');
    } else {
      log('❌ [Backend] Port 5000 is held by a different program, so the CRM server cannot start.');
      dialog.showErrorBox(
        'The CRM server cannot start',
        'Another program on this PC is using port 5000, so the CRM and the mobile app cannot connect.\n\n' +
          'Close that program (or restart the PC), then open Vasantham CRM again.',
      );
    }
    return;
  }

  const candidatePaths = app.isPackaged
    ? [
        path.join(process.resourcesPath, 'backend', 'src', 'server.js'),
        path.join(process.resourcesPath, 'app', 'backend', 'src', 'server.js'),
        path.join(app.getAppPath(), 'backend', 'src', 'server.js'),
        path.join(app.getAppPath(), '..', 'backend', 'src', 'server.js'),
        path.join(__dirname, '../backend/src/server.js'),
      ]
    : [
        path.resolve(__dirname, '../../backend/src/server.js'),
        path.resolve(__dirname, '../backend/src/server.js'),
      ];

  const backendServerPath = candidatePaths.find((p) => fs.existsSync(p));

  if (!backendServerPath) {
    log('⚠️ [Backend Warning] server.js not found. Searched paths:', candidatePaths);
    return;
  }

  log(`🚀 [Backend API] Launching Express server from: ${backendServerPath}`);
  process.env.MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/vasantham_crm';
  process.env.PORT = process.env.PORT || '5000';
  // No built-in secrets: unless backend/.env provides a private JWT_SECRET, each installation creates its own
  // login key once and keeps it with the app's data
  process.env.JWT_SECRET_FILE = process.env.JWT_SECRET_FILE || path.join(app.getPath('userData'), 'login-key');

  const backendCwd = path.dirname(path.dirname(backendServerPath));

  // Run Express inside the Electron main process: saves an entire extra Node runtime (~40-80 MB RAM)
  // and removes one process spawn from startup. Falls back to a child process if require() fails.
  try {
    process.env.NODE_ENV = 'production';
    require(backendServerPath);
    log('🎉 [Backend API] Express server running in-process (shared runtime, low RAM).');
    return;
  } catch (reqErr) {
    log(`⚠️ [Backend] In-process start failed (${reqErr.message}). Falling back to child process...`);
  }

  try {
    backendProcess = spawn(process.execPath, ['--max-old-space-size=192', backendServerPath], {
      env: {
        ...process.env,
        ELECTRON_RUN_AS_NODE: '1',
        PORT: '5000',
        MONGODB_URI: process.env.MONGODB_URI,
        NODE_ENV: 'production',
      },
      cwd: backendCwd,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    backendProcess.stdout?.on('data', (d) => {
      const str = d.toString().trim();
      if (str) log(`[Backend] ${str}`);
    });
    backendProcess.stderr?.on('data', (d) => {
      const str = d.toString().trim();
      if (str) log(`[Backend stderr] ${str}`);
    });
    backendProcess.on('error', (err) => log('❌ [Backend Spawn Error]', err.message));
    backendProcess.on('exit', (code) => log(`⚠️ [Backend Child] Process exited with code ${code}`));
  } catch (err) {
    log('❌ [Backend Spawn Exception]', err.message);
  }
}

function cleanupProcesses() {
  isQuitting = true;
  log('🧹 [Exit Cleanup] Terminating child processes...');
  if (backendProcess && !backendProcess.killed) {
    try {
      if (process.platform === 'win32' && backendProcess.pid) {
        exec(`taskkill /pid ${backendProcess.pid} /T /F`, () => {});
      } else {
        backendProcess.kill('SIGTERM');
      }
    } catch (e) {}
  }
  if (mongoProcess && !mongoProcess.killed) {
    try {
      if (process.platform === 'win32' && mongoProcess.pid) {
        exec(`taskkill /pid ${mongoProcess.pid} /T /F`, () => {});
      } else {
        mongoProcess.kill('SIGTERM');
      }
    } catch (e) {}
  }
}

async function loadAppContent() {
  if (!mainWindow) return;
  const devUrl = process.env.VITE_DEV_SERVER_URL || 'http://localhost:5173';
  const distCandidates = [
    path.join(__dirname, '../dist/index.html'),
    path.join(app.getAppPath(), 'dist/index.html'),
  ];
  const distIndex = distCandidates.find((p) => fs.existsSync(p));

  if (!app.isPackaged) {
    // Dev mode: use the Vite dev server if it is up, otherwise fall back to the last production build
    let devServerUp = true;
    try {
      await waitForUrl(devUrl, 6000);
    } catch (e) {
      devServerUp = false;
    }
    if (!mainWindow) return;
    if (devServerUp) {
      log(`🌐 [Electron] Loading Vite Dev Server: ${devUrl}`);
      mainWindow.loadURL(devUrl);
    } else if (distIndex) {
      log(`⚠️ [Electron] Vite dev server not running at ${devUrl}. Loading built UI: ${distIndex}`);
      mainWindow.loadFile(distIndex);
    } else {
      log(`❌ [Electron] No Vite dev server and no dist build. Run "npm run dev" (or "npm run build") in desktop/.`);
      const msg =
        '<html><body style="margin:0;height:100vh;display:flex;align-items:center;justify-content:center;' +
        'background:#0f172a;color:#e2e8f0;font-family:Segoe UI,sans-serif;text-align:center">' +
        '<div><div style="font-size:20px;font-weight:600;margin-bottom:10px">UI not available</div>' +
        '<div style="font-size:13px;opacity:.75">Start the app with <b>npm run dev</b> from the project root,<br>' +
        'or run <b>npm run build</b> in desktop/ first.</div></div></body></html>';
      mainWindow.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(msg));
    }
    return;
  }

  if (distIndex) {
    log(`📂 [Electron] Loading built UI: ${distIndex}`);
    mainWindow.loadFile(distIndex);
  } else {
    log(`🌐 [Electron] Loading fallback URL: ${devUrl}`);
    mainWindow.loadURL(devUrl);
  }

  // Ensure window is shown once UI load is initiated
  if (mainWindow && !mainWindow.isDestroyed() && !mainWindow.isVisible()) {
    mainWindow.show();
    mainWindow.focus();
  }
}

function createWindow() {
  const iconPath = path.join(__dirname, '../public/logo.png');
  mainWindow = new BrowserWindow({
    width: 1380,
    height: 900,
    minWidth: 800,
    minHeight: 600,
    title: 'Vasantham Tiles & Sanitary Wares — Customer CRM',
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    backgroundColor: '#0f172a',
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      spellcheck: false,
      backgroundThrottling: true,
    },
    show: false,
  });

  mainWindow.setTitle('Vasantham Tiles & Sanitary Wares — Customer CRM');

  // Show a lightweight splash instantly; the real UI loads once the backend is healthy
  const splash =
    '<html><body style="margin:0;height:100vh;display:flex;align-items:center;justify-content:center;' +
    'background:#0f172a;color:#e2e8f0;font-family:Segoe UI,sans-serif;flex-direction:column;gap:12px">' +
    '<div style="font-size:22px;font-weight:600">Vasantham CRM</div>' +
    '<div style="font-size:13px;opacity:.7">Starting services…</div></body></html>';
  mainWindow.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(splash));

  mainWindow.webContents.on('did-fail-load', (event, errorCode, errorDescription, validatedURL) => {
    log(`❌ [Electron Load Failure] URL: ${validatedURL}, Error: ${errorDescription} (${errorCode})`);
  });

  mainWindow.webContents.on('console-message', (event, level, message, line, sourceId) => {
    if (level >= 1) {
      log(`[Renderer Console] [level ${level}] ${message} (${sourceId}:${line})`);
    }
  });

  mainWindow.on('unresponsive', () => {
    log('⚠️ [Window Event] mainWindow became unresponsive');
  });

  mainWindow.on('responsive', () => {
    log('✅ [Window Event] mainWindow became responsive again');
  });

  mainWindow.webContents.on('render-process-gone', (event, details) => {
    log(`❌ [Render Process Gone] Reason: ${details.reason}, ExitCode: ${details.exitCode}`);
    if (mainWindow && !mainWindow.isDestroyed() && details.reason !== 'clean-exit') {
      log('🔄 [Render Process Crash Recovery] Reloading application content...');
      loadAppContent();
    }
  });

  mainWindow.webContents.on('did-finish-load', () => {
    if (mainWindow && !mainWindow.isDestroyed() && !mainWindow.isVisible()) {
      mainWindow.show();
      mainWindow.focus();
    }
  });

  mainWindow.on('close', () => {
    log('🚪 [Window Event] mainWindow closing');
  });

  mainWindow.once('ready-to-show', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.show();
      mainWindow.focus();
    }
  });

  // Fallback to guarantee the window is shown even if ready-to-show event is missed
  setTimeout(() => {
    if (mainWindow && !mainWindow.isDestroyed() && !mainWindow.isVisible()) {
      mainWindow.show();
      mainWindow.focus();
    }
  }, 1200);

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http:') || url.startsWith('https:')) {
      shell.openExternal(url);
      return { action: 'deny' };
    }
    return { action: 'allow' };
  });

  Menu.setApplicationMenu(null);

  // Restore standard zoom shortcuts (Ctrl+=, Ctrl+-, Ctrl+0) even with application menu hidden
  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown' || !(input.control || input.meta) || input.alt) return;
    const wc = mainWindow?.webContents;
    if (!wc) return;
    if (input.key === '=' || input.key === '+') {
      event.preventDefault();
      wc.setZoomFactor(Math.min(1.5, Number((wc.getZoomFactor() + 0.1).toFixed(2))));
    } else if (input.key === '-') {
      event.preventDefault();
      wc.setZoomFactor(Math.max(0.75, Number((wc.getZoomFactor() - 0.1).toFixed(2))));
    } else if (input.key === '0') {
      event.preventDefault();
      wc.setZoomFactor(1);
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(async () => {
  try {
    log('=======================================================');
    log('🚀 Vasantham CRM Electron Application Launch');
    log('UserData path:', app.getPath('userData'));
    log('Log file path:', getLogFile());
    log(`Resource profile: ${LOW_END ? 'LITE / LOW-END (memory/animation saver)' : 'standard'} [source: ${RESOURCE_PROFILE.source}] — ${TOTAL_MEM_GB.toFixed(1)} GB RAM, ${CPU_CORES} CPU cores`);
    log('=======================================================');

    // Open the window immediately (splash) so the app feels instant
    createWindow();

    // Start MongoDB 6.0, then Express backend
    await startBundledMongoDB();
    await startEmbeddedBackend();

    try {
      await waitForUrl('http://127.0.0.1:5000/api/health', 30000);
      log('✨ Backend API healthcheck passed successfully!');
    } catch (e) {
      log('⚠️ API healthcheck timeout, opening UI...');
    }

    loadAppContent();

    keepPcAwake({ powerMonitor, powerSaveBlocker }, log);

    // Non-critical work deferred until the UI is up (netsh spawns are slow and CPU-heavy at launch)
    setTimeout(() => {
      ensureFirewallAccess()
        .then(() => warnIfBlocked({ app, dialog, window: mainWindow, log }))
        .catch((e) => log('⚠️ [Firewall] Block check failed:', e.message));
      const updateIpCandidatePaths = [
        path.resolve(__dirname, '../../scripts/update-ip.js'),
        path.resolve(__dirname, '../scripts/update-ip.js'),
        path.join(process.resourcesPath || '', 'scripts', 'update-ip.js'),
      ];
      const updateIpScript = updateIpCandidatePaths.find((p) => fs.existsSync(p));
      if (updateIpScript) {
        try {
          require(updateIpScript);
        } catch (e) {}
      }
    }, 8000);
  } catch (err) {
    log('❌ Initialization error:', err);
    if (!mainWindow) createWindow();
    loadAppContent();
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
      loadAppContent();
    }
  });
});

app.on('before-quit', () => {
  cleanupProcesses();
});

app.on('will-quit', () => {
  cleanupProcesses();
});

app.on('window-all-closed', () => {
  cleanupProcesses();
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
