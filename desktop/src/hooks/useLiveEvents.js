import { useEffect, useRef } from 'react';
import { getEventsStreamUrl } from '../services/api';

/**
 * Subscribes to the backend SSE `/api/events` stream and invokes `onEvent(topic)`
 * whenever a matching topic changes (debounced so burst writes trigger one reload).
 */
export function useLiveEvents(topics, onEvent, { enabled = true, debounceMs = 400 } = {}) {
  const onEventRef = useRef(onEvent);
  const topicsKey = Array.isArray(topics) ? topics.join(',') : String(topics || '*');

  useEffect(() => {
    onEventRef.current = onEvent;
  }, [onEvent]);

  useEffect(() => {
    if (!enabled || typeof EventSource === 'undefined') return undefined;
    const url = getEventsStreamUrl();
    if (!url) return undefined;

    const allowed = topicsKey === '*' ? null : new Set(topicsKey.split(',').map((t) => t.trim()).filter(Boolean));
    let timer = null;
    let closed = false;
    let source = null;

    const handleChange = (evt) => {
      try {
        const data = evt?.data ? JSON.parse(evt.data) : {};
        const topic = data.topic || 'general';
        if (allowed && !allowed.has(topic)) return;
        if (timer) clearTimeout(timer);
        timer = setTimeout(() => {
          if (!closed && typeof onEventRef.current === 'function') {
            onEventRef.current(topic, data);
          }
        }, debounceMs);
      } catch (e) {
        // ignore malformed frames
      }
    };

    try {
      source = new EventSource(url);
      source.addEventListener('change', handleChange);
    } catch (e) {
      return undefined;
    }

    return () => {
      closed = true;
      if (timer) clearTimeout(timer);
      if (source) {
        source.removeEventListener('change', handleChange);
        source.close();
      }
    };
  }, [enabled, topicsKey, debounceMs]);
}
