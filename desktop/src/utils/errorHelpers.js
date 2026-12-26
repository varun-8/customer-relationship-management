/**
 * Shared error formatting and response-parsing helpers for desktop API & boundaries.
 */
export function isNetworkFailure(error) {
  if (!error) return false;
  const msg = String(error?.message || error || '');
  return (
    (error instanceof TypeError && /failed to fetch|load failed|networkerror|fetch failed/i.test(msg)) ||
    /ERR_CONNECTION_REFUSED|ERR_NETWORK_CHANGED|ECONNREFUSED|network request failed/i.test(msg)
  );
}

export function formatRuntimeError(error, fallback = 'An unexpected error occurred.') {
  if (!error) return fallback;
  if (typeof error === 'string') return error.trim() || fallback;
  if (typeof error?.message === 'string' && error.message.trim()) return error.message.trim();
  try {
    const str = String(error);
    return str && str !== '[object Object]' ? str : fallback;
  } catch {
    return fallback;
  }
}

export function parseResponseMessage(status, contentType = '', rawText = '') {
  const statusLabel = status ? ` (HTTP ${status})` : '';
  const trimmed = String(rawText || '').trim();
  if (!trimmed) {
    return status >= 500
      ? `Server error${statusLabel}. Please try again in a moment.`
      : `Request failed${statusLabel}.`;
  }
  const looksLikeHtml = contentType.includes('text/html') || /^<!doctype|^<html/i.test(trimmed);
  if (looksLikeHtml) {
    return status >= 500
      ? `Server unavailable${statusLabel}. Please ensure the CRM backend is running.`
      : `Unexpected response from server${statusLabel}.`;
  }
  return trimmed.length > 240 ? `${trimmed.slice(0, 240)}…` : trimmed;
}
