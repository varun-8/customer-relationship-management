import { useEffect, useRef } from 'react';
import { getEventsStreamUrl } from '../services/api';

/**
 * Shared singleton EventSource manager per stream URL so multiple mounted views
 * (CustomerContext, Header, active tab) share ONE SSE TCP connection instead of
 * exhausting Chromium's 6-connection-per-host HTTP/1.1 pool.
 */
const sharedStream = {
  url: null,
  source: null,
  subscribers: new Set(),
};

const dispatchToSubscribers = (evt) => {
  let data = {};
  try {
    data = evt?.data ? JSON.parse(evt.data) : {};
  } catch (e) {
    return;
  }
  const topic = data.topic || 'general';
  for (const sub of sharedStream.subscribers) {
    sub.onMessage(topic, data);
  }
};

const ensureSharedConnection = (url) => {
  if (sharedStream.source && sharedStream.url === url) return;
  if (sharedStream.source) {
    sharedStream.source.removeEventListener('change', dispatchToSubscribers);
    sharedStream.source.close();
    sharedStream.source = null;
    sharedStream.url = null;
  }
  if (!url || typeof EventSource === 'undefined') return;
  try {
    const src = new EventSource(url);
    src.addEventListener('change', dispatchToSubscribers);
    sharedStream.source = src;
    sharedStream.url = url;
  } catch (e) {
    sharedStream.source = null;
    sharedStream.url = null;
  }
};

const releaseIfIdle = () => {
  if (sharedStream.subscribers.size === 0 && sharedStream.source) {
    sharedStream.source.removeEventListener('change', dispatchToSubscribers);
    sharedStream.source.close();
    sharedStream.source = null;
    sharedStream.url = null;
  }
};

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

    const subscriber = {
      onMessage(topic, data) {
        if (closed) return;
        if (allowed && !allowed.has(topic)) return;
        if (timer) clearTimeout(timer);
        timer = setTimeout(() => {
          if (!closed && typeof onEventRef.current === 'function') {
            onEventRef.current(topic, data);
          }
        }, debounceMs);
      },
    };

    sharedStream.subscribers.add(subscriber);
    ensureSharedConnection(url);

    return () => {
      closed = true;
      if (timer) clearTimeout(timer);
      sharedStream.subscribers.delete(subscriber);
      releaseIfIdle();
    };
  }, [enabled, topicsKey, debounceMs]);
}
