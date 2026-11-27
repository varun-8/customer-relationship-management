import { spawn } from 'child_process';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const exePath = path.resolve(__dirname, '../desktop/dist-exe/win-unpacked/Vasantham CRM.exe');

if (!fs.existsSync(exePath)) {
  console.error(`❌ Executable not found at: ${exePath}`);
  console.error('Please run "npm run build:exe" first.');
  process.exit(1);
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
