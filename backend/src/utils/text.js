/** Makes typed text safe to put inside a regular expression: "+91" or "(" must search for those characters. */
const escapeRegex = (value) => String(value ?? '').replace(/\0/g, '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** A case-insensitive "contains" search for whatever the user typed (length capped). */
const containsRegex = (value) => new RegExp(escapeRegex(String(value ?? '').trim().slice(0, 100)), 'i');

module.exports = { escapeRegex, containsRegex };
