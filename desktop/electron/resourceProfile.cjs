const os = require('os');
const path = require('path');
const fs = require('fs');

const PROFILE_FILENAME = 'resource-profile.json';

function getProfilePath(userDataDir) {
  const dir = userDataDir
    || (process.env.APPDATA ? path.join(process.env.APPDATA, 'vasantham-crm-desktop') : path.join(os.homedir(), 'vasantham-crm-desktop'));
  return path.join(dir, PROFILE_FILENAME);
}

function readSavedMode(userDataDir) {
  try {
    const file = getProfilePath(userDataDir);
    if (!fs.existsSync(file)) return null;
    const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (raw && (raw.mode === 'lite' || raw.mode === 'standard' || raw.mode === 'auto')) {
      return raw.mode;
    }
  } catch (e) {}
  return null;
}

function resolveResourceProfile(userDataDir) {
  const totalMemGB = os.totalmem() / 1024 ** 3;
  const cpuCores = (os.cpus() || []).length || 1;
  const hardwareLowEnd = totalMemGB <= 4.5 || cpuCores <= 2;

  let mode = hardwareLowEnd ? 'lite' : 'standard';
  let source = 'auto';

  if (process.env.VASANTHAM_LOW_END === '1') {
    mode = 'lite';
    source = 'env';
  } else if (process.env.VASANTHAM_LOW_END === '0') {
    mode = 'standard';
    source = 'env';
  } else {
    const saved = readSavedMode(userDataDir);
    if (saved === 'lite' || saved === 'standard') {
      mode = saved;
      source = 'saved';
    }
  }

  const isLite = mode === 'lite';
  return {
    mode,
    isLite,
    source,
    savedMode: readSavedMode(userDataDir) || 'auto',
    totalMemGB: Number(totalMemGB.toFixed(1)),
    cpuCores,
    hardwareLowEnd,
    rendererHeapMb: isLite ? 192 : 384,
    semiSpaceMb: isLite ? 4 : 16,
    diskCacheBytes: isLite ? 16 * 1024 * 1024 : 32 * 1024 * 1024,
    mediaCacheBytes: isLite ? 8 * 1024 * 1024 : 16 * 1024 * 1024,
    threadPoolSize: isLite ? '2' : '4',
    mongoMaxConns: isLite ? '30' : '60',
    mongoSlowMs: isLite ? '5000' : '2000',
  };
}

module.exports = { getProfilePath, readSavedMode, resolveResourceProfile, PROFILE_FILENAME };
