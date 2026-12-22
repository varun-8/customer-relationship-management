import { useEffect, useRef } from 'react';

/**
 * Polls `callback` every `intervalMs`, but only while the window is visible and focused,
 * and never overlaps a still-running request. Fires once when the window becomes active again
 * after being hidden, so data is fresh the moment the user returns.
 */
export function useVisiblePolling(callback, intervalMs, deps = []) {
  const cbRef = useRef(callback);
  cbRef.current = callback;

  useEffect(() => {
    let timer = null;
    let running = false;
    let stopped = false;

    const isActive = () =>
      typeof document === 'undefined' ||
      (document.visibilityState === 'visible' && (typeof document.hasFocus !== 'function' || document.hasFocus()));

    const tick = async () => {
      if (stopped || running || !isActive()) return;
      running = true;
      try {
        await cbRef.current();
      } catch (e) {
        // polling errors are non-fatal
      } finally {
        running = false;
      }
    };

    const isLite =
      typeof document !== 'undefined' && document.documentElement?.getAttribute('data-perf-mode') === 'lite';
    const effectiveIntervalMs = isLite ? Math.max(intervalMs, intervalMs * 2) : intervalMs;

    const start = () => {
      if (!timer) timer = setInterval(tick, effectiveIntervalMs);
    };
    const stop = () => {
      if (timer) {
        clearInterval(timer);
        timer = null;
      }
    };
    const onActivity = () => {
      if (isActive()) {
        start();
        tick();
      } else {
        stop();
      }
    };

    if (isActive()) start();
    document.addEventListener('visibilitychange', onActivity);
    window.addEventListener('focus', onActivity);
    window.addEventListener('blur', onActivity);

    return () => {
      stopped = true;
      stop();
      document.removeEventListener('visibilitychange', onActivity);
      window.removeEventListener('focus', onActivity);
      window.removeEventListener('blur', onActivity);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [intervalMs, ...deps]);
}
