// Dev only. Imported FIRST in index.js so it is active before any other module runs.
// React Native logs unhandled promise rejections without a stack ("undefined is not a function");
// this prints the real error + stack so the failing source line is visible in the Metro log.
if (__DEV__) {
  try {
    global.HermesInternal?.enablePromiseRejectionTracker?.({
      allRejections: true,
      onUnhandled: (id, error) => {
        console.warn(`[Unhandled promise #${id}]`, (error && (error.stack || error.message)) || String(error));
      },
    });
  } catch (e) {}
}
