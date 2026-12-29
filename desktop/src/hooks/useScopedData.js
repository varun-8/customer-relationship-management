import { useCallback, useEffect, useRef, useState } from 'react';

// Never render rows under a different query. Newer requests win even for
// consecutive refreshes of the same query (SSE, polling, retry).
export function useScopedData(key, load, delay = 0) {
  const sequence = useRef(0);
  const loader = useRef(load);
  loader.current = load;
  const [state, setState] = useState({});
  const refresh = useCallback(async () => {
    const id = ++sequence.current;
    setState(old => ({ ...(old.key === key ? old : {}), key, loading: true }));
    try {
      const data = await loader.current();
      if (sequence.current === id) setState({ key, data, updated: new Date().toLocaleTimeString() });
    } catch (err) {
      if (sequence.current === id) setState(old => ({
        key, updated: old.updated, error: err.message || 'Unable to load records. Check the connection.',
      }));
    }
  }, [key]);

  useEffect(() => {
    const timer = setTimeout(refresh, delay);
    return () => {
      clearTimeout(timer);
      sequence.current += 1;
    };
  }, [refresh, delay]);

  return { ...(state.key === key ? state : { loading: true }), refresh };
}
