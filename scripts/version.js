#!/usr/bin/env node
/**
 * Single-source version manager.
 * Source of truth: root package.json "version".
 *
 *   node scripts/version.js sync            -> copy root version into every app (no bump)
 *   node scripts/version.js bump [patch|minor|major]   -> bump root version, then sync
 *   node scripts/version.js get             -> print current version
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const rel = (...p) => path.join(ROOT, ...p);

const JSON_TARGETS = ['package.json', 'desktop/package.json', 'backend/package.json', 'mobile/package.json'];
const APP_JSON = 'mobile/app.json';
const LOCK_FILES = ['package-lock.json', 'desktop/package-lock.json', 'backend/package-lock.json', 'mobile/package-lock.json'];

const readJson = (f) => JSON.parse(fs.readFileSync(rel(f), 'utf8'));
const detectEol = (f) => (fs.readFileSync(rel(f), 'utf8').includes('\r\n') ? '\r\n' : '\n');
const writeJson = (f, obj) => {
  const eol = detectEol(f);
  fs.writeFileSync(rel(f), JSON.stringify(obj, null, 2).replace(/\n/g, eol) + eol);
};

const parse = (v) => {
  const m = /^(\d+)\.(\d+)\.(\d+)/.exec(v || '');
  if (!m) throw new Error(`Invalid semver: ${v}`);
  return [Number(m[1]), Number(m[2]), Number(m[3])];
};

// Monotonic integer for Android versionCode: 1.2.3 -> 10203
const toBuildNumber = (v) => {
  const [a, b, c] = parse(v);
  return a * 10000 + b * 100 + c;
};

function sync() {
  const version = readJson('package.json').version;
  const changed = [];

  for (const f of JSON_TARGETS) {
    if (!fs.existsSync(rel(f))) continue;
    const j = readJson(f);
    if (j.version !== version) {
      j.version = version;
      writeJson(f, j);
      changed.push(f);
    }
  }

  // Lockfiles mirror the package version at the top (and under packages[""]) — keep them aligned
  for (const f of LOCK_FILES) {
    if (!fs.existsSync(rel(f))) continue;
    const j = readJson(f);
    let dirty = false;
    if (j.version !== undefined && j.version !== version) { j.version = version; dirty = true; }
    if (j.packages && j.packages[''] && j.packages[''].version !== version) { j.packages[''].version = version; dirty = true; }
    if (dirty) { writeJson(f, j); changed.push(f); }
  }

  if (fs.existsSync(rel(APP_JSON))) {
    const j = readJson(APP_JSON);
    const build = toBuildNumber(version);
    let dirty = false;
    j.expo = j.expo || {};
    if (j.expo.version !== version) { j.expo.version = version; dirty = true; }
    j.expo.android = j.expo.android || {};
    if (j.expo.android.versionCode !== build) { j.expo.android.versionCode = build; dirty = true; }
    j.expo.ios = j.expo.ios || {};
    if (j.expo.ios.buildNumber !== String(build)) { j.expo.ios.buildNumber = String(build); dirty = true; }
    if (dirty) { writeJson(APP_JSON, j); changed.push(APP_JSON); }
  }

  return { version, changed };
}

function bump(level = 'patch') {
  const root = readJson('package.json');
  let [a, b, c] = parse(root.version);
  if (level === 'major') { a += 1; b = 0; c = 0; }
  else if (level === 'minor') { b += 1; c = 0; }
  else { c += 1; }
  root.version = `${a}.${b}.${c}`;
  writeJson('package.json', root);
  return sync();
}

const [cmd = 'sync', arg] = process.argv.slice(2);
try {
  if (cmd === 'get') {
    console.log(readJson('package.json').version);
  } else if (cmd === 'bump') {
    const r = bump(arg || 'patch');
    console.log(`Version bumped to ${r.version}`);
    r.changed.forEach((f) => console.log(`  updated ${f}`));
  } else if (cmd === 'sync') {
    const r = sync();
    console.log(`Version ${r.version} ${r.changed.length ? 'synced:' : 'already in sync'}`);
    r.changed.forEach((f) => console.log(`  updated ${f}`));
  } else {
    console.error('Usage: node scripts/version.js [sync|bump [patch|minor|major]|get]');
    process.exit(1);
  }
} catch (e) {
  console.error('[version]', e.message);
  process.exit(1);
}
