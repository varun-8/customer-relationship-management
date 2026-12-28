/**
 * Lightweight Server-Sent Events (SSE) hub for real-time desktop/mobile invalidation.
 * No external dependencies; keeps a capped set of open HTTP response streams and
 * broadcasts tiny JSON notifications when API writes succeed.
 */

const clients = new Set();
const MAX_CLIENTS = 50;
const HEARTBEAT_MS = process.env.VASANTHAM_LOW_END === '1' ? 45000 : 25000;

let heartbeatTimer = null;

const ensureHeartbeat = () => {
  if (heartbeatTimer) return;
  heartbeatTimer = setInterval(() => {
    if (clients.size === 0) {
      clearInterval(heartbeatTimer);
      heartbeatTimer = null;
      return;
    }
    for (const res of clients) {
      try {
        res.write(': ping\n\n');
      } catch (e) {
        clients.delete(res);
      }
    }
  }, HEARTBEAT_MS);
  if (heartbeatTimer.unref) heartbeatTimer.unref();
};

const topicFromUrl = (url = '') => {
  const path = String(url).split('?')[0].toLowerCase();
  if (path.startsWith('/api/customers')) return 'customers';
  if (path.startsWith('/api/followups')) return 'followups';
  if (path.startsWith('/api/quotations')) return 'quotations';
  if (path.startsWith('/api/catalog')) return 'quotations';
  if (path.startsWith('/api/referrers')) return 'referrers';
  if (path.startsWith('/api/kpi')) return 'kpi';
  if (path.startsWith('/api/lost-sales')) return 'lost-sales';
  if (path.startsWith('/api/users')) return 'users';
  if (path.startsWith('/api/settings/device-heartbeat') || path.startsWith('/api/settings/connected-devices')) return 'devices';
  if (path.startsWith('/api/settings')) return 'settings';
  if (path.startsWith('/api/branding')) return 'settings';
  if (path.startsWith('/api/backup')) return 'backup';
  if (path.startsWith('/api/dashboard')) return 'dashboard';
  return 'general';
};

const broadcast = (topic, payload = {}) => {
  if (clients.size === 0) return;
  const data = JSON.stringify({ topic, at: Date.now(), ...payload });
  const frame = `event: change\ndata: ${data}\n\n`;
  for (const res of clients) {
    try {
      res.write(frame);
      if (typeof res.flush === 'function') res.flush();
    } catch (e) {
      clients.delete(res);
    }
  }
};

const sseHandler = (req, res) => {
  if (clients.size >= MAX_CLIENTS) {
    return res.status(503).json({ success: false, message: 'Too many live listeners connected.' });
  }

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  if (typeof res.flushHeaders === 'function') res.flushHeaders();

  res.write(`event: connected\ndata: ${JSON.stringify({ at: Date.now() })}\n\n`);
  if (typeof res.flush === 'function') res.flush();

  clients.add(res);
  ensureHeartbeat();

  // Periodically reauthenticate even on a LAN connection that never drops.
  const lifetime = setTimeout(() => res.end(), 5 * 60 * 1000);
  lifetime.unref();
  const cleanup = () => {
    clearTimeout(lifetime);
    clients.delete(res);
  };
  req.on('close', cleanup);
  req.on('error', cleanup);
  res.on('close', cleanup);
};

module.exports = { broadcast, sseHandler, topicFromUrl };
