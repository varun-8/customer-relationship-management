import { spawn } from 'child_process';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Builds can land in more than one folder (dist-exe, or dist-exe-new/-next when the running app blocks overwriting it).
// Always start the NEWEST one, so the command never opens an out-of-date app.
const desktopDir = path.resolve(__dirname, '../desktop');
const candidates = fs.readdirSync(desktopDir).filter((d) => /^dist-exe/.test(d) && fs.statSync(path.join(desktopDir, d)).isDirectory())
  .map((dir) => {
    const exe = path.join(desktopDir, dir, 'win-unpacked', 'Vasantham CRM.exe');
    const asar = path.join(desktopDir, dir, 'win-unpacked', 'resources', 'app.asar');
    return fs.existsSync(exe) && fs.existsSync(asar) ? { dir, exe, builtAt: fs.statSync(asar).mtimeMs } : null;
  })
  .filter(Boolean)
  .sort((a, b) => b.builtAt - a.builtAt);

if (candidates.length === 0) {
  console.error('❌ No built app found in desktop/dist-exe or desktop/dist-exe-new.');
  console.error('Please run "npm run build:exe" first.');
  process.exit(1);
}
const exePath = candidates[0].exe;

// Warn when source files are newer than the build
const newestSource = (dir) => {
  let newest = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) newest = Math.max(newest, newestSource(full));
    else newest = Math.max(newest, fs.statSync(full).mtimeMs);
  }
  return newest;
};
const sourceTime = Math.max(newestSource(path.join(desktopDir, 'src')), newestSource(path.resolve(__dirname, '../backend/src')));
if (sourceTime > candidates[0].builtAt + 1000) {
  console.warn('⚠️  The code has changed since this app was built. Run "npm run build:exe" (close the app first) to include the latest changes.');
}

// Clean environment to prevent IDE terminal from hijacking Electron as Node.js
const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;

console.log('=======================================================');
console.log('💎 Launching Vasantham CRM Executable');
console.log(`Path: ${exePath}`);
console.log('=======================================================');

const proc = spawn(exePath, [], {
  detached: true,
  stdio: 'ignore',
  env,
});

proc.unref();

console.log('✅ Executable launched successfully in the background!');
process.exit(0);
