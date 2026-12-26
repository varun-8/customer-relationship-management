import { useCallback, useEffect, useRef } from 'react';

/**
 * Schedules timeouts that are automatically cleared when the component unmounts,
 * preventing state updates on unmounted components and leaked timer handles.
 */
export function useSafeTimeout() {
  const timersRef = useRef(new Set());

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((id) => clearTimeout(id));
      timers.clear();
    };
  }, []);

  const setSafeTimeout = useCallback((fn, delay) => {
    const id = setTimeout(() => {
      timersRef.current.delete(id);
      fn();
    }, delay);
    timersRef.current.add(id);
    return id;
  }, []);

  const clearSafeTimeout = useCallback((id) => {
    if (id != null) {
      clearTimeout(id);
      timersRef.current.delete(id);
    }
  }, []);

  return { setSafeTimeout, clearSafeTimeout };
}
