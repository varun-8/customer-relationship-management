// Turns whatever went wrong into something a showroom person can act on: a short title, a plain sentence, and
// whether trying again could help. `action` is what the person was doing, e.g. "save the item".
export const describeError = (err, action = 'finish that') => {
  const raw = (err && err.message) || (typeof err === 'string' ? err : '') || '';
  const details = Array.isArray(err?.errors) ? err.errors.map((d) => (typeof d === 'string' ? d : d?.message || d?.msg)).filter(Boolean) : [];
  const status = err?.status;

  if (err?.isNetworkError) return { kind: 'offline', title: 'Cannot reach the CRM server', message: `Check that the CRM server is running and this computer is connected, then try to ${action} again.`, retryable: true, details };
  if (err?.isTimeout) return { kind: 'slow', title: 'The server took too long', message: `Nothing was lost. Wait a moment and try to ${action} again.`, retryable: true, details };
  if (status === 401) return { kind: 'auth', title: 'Please sign in again', message: 'Your sign-in has ended. Sign in and then try again.', retryable: false, details };
  if (status === 403) return { kind: 'denied', title: 'Not allowed', message: raw || `Your account cannot ${action}. Ask the owner if you need this.`, retryable: false, details };
  if (status === 404) return { kind: 'missing', title: 'Not found', message: raw || 'This was removed or changed by someone else. Refresh and look again.', retryable: true, details };
  if (status === 409) return { kind: 'conflict', title: 'Already changed', message: raw || 'Someone else changed this just now. Refresh and try again.', retryable: true, details };
  if (status === 413) return { kind: 'invalid', title: 'Too much to send', message: 'Reduce the number of rows or lines and try again.', retryable: false, details };
  if (status === 429) return { kind: 'slow', title: 'Too many requests', message: 'Wait a few seconds and try again.', retryable: true, details };
  if (status >= 500) return { kind: 'server', title: 'The server hit a problem', message: `Nothing was saved. Try to ${action} again in a moment. If it keeps happening, restart the CRM server.`, retryable: true, details };
  if (status === 400 || status === 422) return { kind: 'invalid', title: `Could not ${action}`, message: raw || 'Some details are not valid.', retryable: false, details };
  return { kind: 'unknown', title: `Could not ${action}`, message: raw || 'Something went wrong. Please try again.', retryable: true, details };
};

/** Shows a failed background action (delete, hide, reorder…) as a toast in the same plain words. */
export const notifyError = (toast, err, action) => {
  const d = describeError(err, action);
  toast.error(d.message, d.title);
};
