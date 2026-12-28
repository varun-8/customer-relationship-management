const { randomBytes } = require('crypto');

// EventSource cannot send headers. Exchange the session for a one-use capability
// scoped to this route. Re-check account and password version on redemption.
const tickets = new Map();
const TTL = 15000;
const LIMIT = 200;

function issueTicket(req, res) {
  const now = Date.now();
  for (const [key, entry] of tickets) {
    if (entry.until <= now) tickets.delete(key);
  }
  if (tickets.size >= LIMIT) return res.status(429).json({ message: 'Retry live updates shortly.' });
  const ticket = randomBytes(32).toString('hex');
  tickets.set(ticket, { authorization: req.headers.authorization, until: now + TTL });
  res.set('Cache-Control', 'no-store').json({ ticket });
}

function redeemTicket(req, res, next) {
  const key = req.query.ticket;
  const entry = tickets.get(key);
  tickets.delete(key);
  if (!entry || entry.until <= Date.now()) return res.status(401).end();
  req.headers.authorization = entry.authorization;
  next();
}

module.exports = { issueTicket, redeemTicket };
