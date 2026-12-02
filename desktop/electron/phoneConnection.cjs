// Keeps the desktop reachable for the phone app, and says why when it cannot be.
const http = require('http');
const path = require('path');
const fs = require('fs');
const { execFile } = require('child_process');

/** What is answering on the CRM port: 'crm', or 'other' when some different program holds it. */
function whoIsOnPort(port, timeoutMs = 4000) {
  return new Promise((resolve) => {
    const req = http.get({ host: '127.0.0.1', port, path: '/api/health', timeout: timeoutMs }, (res) => {
      let body = '';
      res.on('data', (chunk) => {
        body += chunk;
        if (body.length > 20000) req.destroy();
      });
      res.on('end', () => resolve(/crm backend/i.test(body) ? 'crm' : 'other'));
    });
    req.on('timeout', () => req.destroy());
    req.on('error', () => resolve('other'));
  });
}

/**
 * A sleeping PC drops every phone. While the CRM is open and the PC is plugged in, Windows is asked not to go to
 * sleep by itself (the screen may still switch off). On battery the normal power settings apply.
 */
function keepPcAwake({ powerMonitor, powerSaveBlocker }, log) {
  let id = null;
  const apply = () => {
    const onBattery = powerMonitor.isOnBatteryPower();
    if (!onBattery && id === null) {
      id = powerSaveBlocker.start('prevent-app-suspension');
      log('🔌 [Power] Plugged in: the PC will not sleep while the CRM is open, so phones stay connected.');
    } else if (onBattery && id !== null) {
      powerSaveBlocker.stop(id);
      id = null;
      log('🔋 [Power] On battery: normal sleep settings apply.');
    }
  };
  powerMonitor.on('on-ac', apply);
  powerMonitor.on('on-battery', apply);
  apply();
}

/**
 * Number of enabled inbound "Block" firewall rules for this program. Windows creates them when its own
 * "allow access?" window is cancelled, and a Block rule wins over the rule that opens port 5000.
 */
function countBlockRules(programPath) {
  const script =
    '@(Get-NetFirewallApplicationFilter -Program $env:CRM_PROGRAM -ErrorAction SilentlyContinue | Get-NetFirewallRule | ' +
    "Where-Object { $_.Direction -eq 'Inbound' -and $_.Action -eq 'Block' -and $_.Enabled -eq 'True' }).Count";
  return new Promise((resolve) => {
    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', script],
      { windowsHide: true, timeout: 45000, env: { ...process.env, CRM_PROGRAM: programPath } },
      (error, stdout) => resolve(error ? 0 : Number.parseInt(String(stdout).trim(), 10) || 0),
    );
  });
}

/** Tells the owner, at most once a week, how to unblock the app. Nothing in the firewall is changed here. */
async function warnIfBlocked({ app, dialog, window, log }) {
  if (process.platform !== 'win32' || !app.isPackaged || process.env.VASANTHAM_SKIP_FIREWALL === '1') return;
  const blocked = await countBlockRules(process.execPath);
  if (!blocked) return;
  log(`⚠️ [Firewall] ${blocked} inbound Block rule(s) for this app: phones cannot connect until it is allowed.`);

  const stateFile = path.join(app.getPath('userData'), 'firewall-block-notice.json');
  try {
    if (Date.now() - JSON.parse(fs.readFileSync(stateFile, 'utf8')).shownAt < 7 * 24 * 3600 * 1000) return;
  } catch (e) {}
  fs.writeFileSync(stateFile, JSON.stringify({ shownAt: Date.now() }));

  await dialog.showMessageBox(window || undefined, {
    type: 'warning',
    title: 'Phones are blocked from connecting',
    message: 'Windows Firewall is blocking Vasantham CRM.',
    detail:
      'To let the mobile app connect:\n\n' +
      '1. Open Windows Security, then "Firewall & network protection".\n' +
      '2. Choose "Allow an app through firewall", then "Change settings".\n' +
      `3. Tick "${path.basename(process.execPath, '.exe')}" for both Private and Public, then press OK.`,
    buttons: ['OK'],
    noLink: true,
  });
}

module.exports = { whoIsOnPort, keepPcAwake, countBlockRules, warnIfBlocked };
