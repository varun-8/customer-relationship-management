#!/usr/bin/env node
/**
 * Prepares a SLIM copy of the backend for the Windows installer.
 *
 * Why: packaging ../backend directly shipped ~183 MB — dev-only packages, a second copy of the MongoDB binary
 * (already bundled separately as resources/mongodb) and tests. This stages only what the server needs at runtime:
 *   desktop/.stage/backend/{src, package.json, package-lock.json, node_modules (production only)}
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'backend');
const STAGE = path.join(ROOT, 'desktop', '.stage', 'backend');

const rmrf = (p) => fs.rmSync(p, { recursive: true, force: true });

const copyDir = (from, to, skip = () => false) => {
  fs.mkdirSync(to, { recursive: true });
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    const a = path.join(from, entry.name);
    const b = path.join(to, entry.name);
    if (skip(a, entry)) continue;
    if (entry.isDirectory()) copyDir(a, b, skip);
    else fs.copyFileSync(a, b);
  }
};

console.log('📦 [stage-backend] Preparing slim backend for packaging…');
fs.mkdirSync(STAGE, { recursive: true });

// 1. Source code (without tests)
rmrf(path.join(STAGE, 'src'));
copyDir(path.join(SRC, 'src'), path.join(STAGE, 'src'), (p, e) => e.isDirectory() && e.name === 'tests');

// 2. Manifests
for (const f of ['package.json', 'package-lock.json']) {
  if (fs.existsSync(path.join(SRC, f))) fs.copyFileSync(path.join(SRC, f), path.join(STAGE, f));
}

// 3. Production-only dependencies (reinstall only when the lockfile changed)
const lockPath = path.join(STAGE, 'package-lock.json');
const hash = crypto.createHash('sha1').update(fs.existsSync(lockPath) ? fs.readFileSync(lockPath) : fs.readFileSync(path.join(STAGE, 'package.json'))).digest('hex');
const hashFile = path.join(STAGE, '.deps-hash');
const upToDate = fs.existsSync(path.join(STAGE, 'node_modules')) && fs.existsSync(hashFile) && fs.readFileSync(hashFile, 'utf8') === hash;

if (upToDate) {
  console.log('   ✓ production dependencies already installed');
} else {
  rmrf(path.join(STAGE, 'node_modules'));
  const cmd = fs.existsSync(lockPath) ? 'npm ci --omit=dev --no-audit --no-fund' : 'npm install --omit=dev --no-audit --no-fund';
  console.log(`   → ${cmd}`);
  execSync(cmd, { cwd: STAGE, stdio: 'inherit', shell: true });
  fs.writeFileSync(hashFile, hash);
}

const size = (dir) => {
  let total = 0;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    total += e.isDirectory() ? size(p) : fs.statSync(p).size;
  }
  return total;
};
console.log(`✅ [stage-backend] Ready: ${(size(STAGE) / 1048576).toFixed(1)} MB at ${path.relative(ROOT, STAGE)}`);
