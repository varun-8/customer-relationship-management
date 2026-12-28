// Finds the desktop CRM on the local network. No React Native imports, so it can be tested with plain Node.

const SERVICE_PATTERN = /crm backend/i;
export const DEFAULT_PORT = 5000;

// Only used when the phone cannot tell us its own address
const COMMON_SUBNETS = ['192.168.1', '192.168.0', '192.168.29', '192.168.43', '192.168.137', '10.0.0', '172.20.10'];

export const normalizeApiBase = (url) => {
  const clean = String(url || '').trim().replace(/\/+$/, '');
  if (!clean) return '';
  return clean.endsWith('/api') ? clean : `${clean}/api`;
};

export const isPrivateIPv4 = (ip) => /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)\d/.test(String(ip || ''));

// QR codes and manual hosts must never send credentials over public cleartext HTTP.
export function isSafeApiBase(base) {
  try {
    const url = new URL(base);
    if (url.username || url.password || url.search || url.hash) return false;
    if (url.protocol === 'https:') return true;
    const host = url.hostname;
    return url.protocol === 'http:' && (
      ['localhost', '127.0.0.1', '[::1]'].includes(host) ||
      (/^\d+\.\d+\.\d+\.\d+$/.test(host) && isPrivateIPv4(host)) ||
      /^[a-z0-9-]+(?:\.local)?$/i.test(host)
    );
  } catch {
    return false;
  }
}

const lanAddressOf = (url) => {
  const match = /^https?:\/\/(\d+\.\d+\.\d+)\.(\d+)(?::|\/|$)/.exec(String(url || ''));
  if (!match) return null;
  const ip = `${match[1]}.${match[2]}`;
  // 10.0.2.2 is the Android emulator's alias for its host, not a real network to scan
  return isPrivateIPv4(ip) && match[1] !== '10.0.2' ? { prefix: match[1], last: Number(match[2]) } : null;
};

/** Returns { host, serverId, data } only when the address really is our CRM server. */
export async function probe(base, { timeoutMs = 1500, fetchImpl } = {}) {
  if (!isSafeApiBase(base)) return null;
  const doFetch = fetchImpl || fetch;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await doFetch(`${base}/health`, { signal: controller.signal });
    if (!res.ok) return null;
    const data = await res.json();
    if (!SERVICE_PATTERN.test(String(data?.service || ''))) return null;
    return { host: base, serverId: data.serverId || null, data };
  } catch (e) {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Once the phone has paired with one desktop, automatic search must not hop to a different one
 * (for example a second PC running the CRM). Older servers send no id, so for them only the saved address counts.
 */
export const isSameServer = (hit, pinnedId, storedHost) =>
  !pinnedId || hit.serverId === pinnedId || (!hit.serverId && hit.host === storedHost);

/** Probes many addresses a few at a time and resolves on the FIRST good answer (never waits for dead ones). */
export function raceHosts(urls, { concurrency = 40, timeoutMs = 1500, accept, probeImpl = probe, shouldStop } = {}) {
  return new Promise((resolve) => {
    let next = 0;
    let active = 0;
    let done = false;
    const finish = (result) => {
      if (done) return;
      done = true;
      resolve(result);
    };
    const pump = () => {
      if (done) return;
      if (shouldStop && shouldStop()) {
        finish(null);
        return;
      }
      while (active < concurrency && next < urls.length) {
        const url = urls[next];
        next += 1;
        active += 1;
        probeImpl(url, { timeoutMs })
          .catch(() => null)
          .then((hit) => {
            active -= 1;
            if (hit && (!accept || accept(hit))) finish(hit);
            else pump();
          });
      }
      if (active === 0 && next >= urls.length) finish(null);
    };
    pump();
  });
}

/** All 254 addresses of a /24, likeliest first: previously used ones, then those numerically closest to the phone. */
export const subnetUrls = (prefix, { port = DEFAULT_PORT, priority = [], around = 1, skip } = {}) => {
  const all = Array.from({ length: 254 }, (_, i) => i + 1).filter((n) => n !== skip);
  const first = [...new Set(priority)].filter((n) => all.includes(n));
  const rest = all.filter((n) => !first.includes(n)).sort((a, b) => Math.abs(a - around) - Math.abs(b - around) || a - b);
  return [...first, ...rest].map((n) => `http://${prefix}.${n}:${port}/api`);
};

/**
 * Which /24 blocks to search, likeliest first. A phone only knows its own address, so besides its own block:
 *  - the block the desktop used last time (a larger office network spans several), and
 *  - on 10.x and 172.x networks, which are often wider than one block, the two blocks either side.
 */
export const prefixesToScan = (deviceIp, remembered = []) => {
  if (!isPrivateIPv4(deviceIp)) return [...new Set([...remembered, ...COMMON_SUBNETS])];
  const [a, b, c] = deviceIp.split('.').map(Number);
  const prefixes = [`${a}.${b}.${c}`, ...remembered.filter((p) => p.startsWith(`${a}.${b}.`))];
  if (a === 10 || a === 172) {
    for (const step of [1, -1, 2, -2]) {
      if (c + step >= 0 && c + step <= 255) prefixes.push(`${a}.${b}.${c + step}`);
    }
  }
  return [...new Set(prefixes)];
};

export async function discoverServer({
  storedHost,
  extraHosts = [],
  pinnedId = null,
  deviceIp = null,
  port = DEFAULT_PORT,
  fullScan = true,
  onProgress,
  shouldStop,
  probeImpl = probe,
} = {}) {
  const accept = (hit) => isSameServer(hit, pinnedId, storedHost);

  // 1. Addresses we already know about: instant when nothing has changed
  const known = [...new Set([storedHost, ...extraHosts].map(normalizeApiBase).filter(Boolean))];
  if (known.length > 0) {
    const hit = await raceHosts(known, { concurrency: known.length, timeoutMs: 3000, accept, probeImpl, shouldStop });
    if (hit) return hit;
  }
  if (!fullScan) return null;

  // 2. Search the whole network the phone is on (the PC's address may have changed)
  const remembered = known.map(lanAddressOf).filter(Boolean);
  const prefixes = prefixesToScan(deviceIp, remembered.map((r) => r.prefix));
  const ownParts = isPrivateIPv4(deviceIp) ? deviceIp.split('.') : null;
  const ownPrefix = ownParts ? ownParts.slice(0, 3).join('.') : null;
  const around = ownParts ? Number(ownParts[3]) : 1;

  for (const prefix of prefixes) {
    if (shouldStop && shouldStop()) return null;
    if (onProgress) onProgress(`Searching your network (${prefix}.x)…`);
    const priority = remembered.map((r) => r.last);
    // the phone's own address is skipped, but only inside its own block
    const urls = subnetUrls(prefix, { port, priority, around, skip: prefix === ownPrefix ? around : undefined });
    const hit = await raceHosts(urls, { concurrency: 40, timeoutMs: 1500, accept, probeImpl, shouldStop });
    if (hit) return hit;
  }
  return null;
}
