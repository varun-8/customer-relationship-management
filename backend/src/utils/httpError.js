/**
 * Safe Express error responder that maps common Mongoose errors to clear 4xx responses,
 * logs unexpected exceptions server-side, and avoids leaking internal error details to clients.
 */
const sendServerError = (res, error, context = 'API request', fallback = 'The server could not complete that request. Please try again.') => {
  if (error && error.name === 'CastError') {
    return res.status(404).json({ success: false, message: 'That record was not found.' });
  }
  if (error && error.code === 11000) {
    return res.status(409).json({ success: false, message: 'A record with the same unique value already exists.' });
  }
  if (error && error.name === 'ValidationError') {
    const msg = Object.values(error.errors || {}).map((x) => x.message).filter(Boolean).join(' ');
    return res.status(400).json({ success: false, message: msg || 'Some submitted details are not valid.' });
  }
  console.error(`[${context}]`, error && error.message ? error.message : error);
  return res.status(500).json({ success: false, message: fallback });
};

module.exports = { sendServerError };
