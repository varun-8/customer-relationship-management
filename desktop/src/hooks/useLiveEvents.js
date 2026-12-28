import { useEffect, useRef } from 'react';
import { getEventsStreamUrl } from '../services/api';

/**
 * Shared singleton EventSource manager per stream URL so multiple mounted views
 * (CustomerContext, Header, active tab) share ONE SSE TCP connection instead of
 * exhausting Chromium's 6-connection-per-host HTTP/1.1 pool.
 */
const sharedStream = {
  connecting: false,
  retry: null,
  generation: 0,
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

const retryConnection = () => {
  if (!sharedStream.subscribers.size || sharedStream.retry) return;
  sharedStream.retry = setTimeout(() => {
    sharedStream.retry = null;
    ensureSharedConnection();
  }, 3000);
};

async function ensureSharedConnection() {
  if (sharedStream.source || sharedStream.connecting || sharedStream.retry) return;
  const generation = sharedStream.generation;
  sharedStream.connecting = true;
  try {
    const url = await getEventsStreamUrl();
    if (!url || generation !== sharedStream.generation) return;
    const src = new EventSource(url);
    src.addEventListener('change', dispatchToSubscribers);
    src.onerror = () => {
      src.close(); // never let EventSource replay a consumed ticket
      if (sharedStream.source !== src) return;
      sharedStream.source = null;
      retryConnection();
    };
    sharedStream.source = src;
  } catch (error) {
    if (generation === sharedStream.generation && error.status !== 401) retryConnection();
  } finally {
    if (generation === sharedStream.generation) sharedStream.connecting = false;
  }
}

const releaseIfIdle = () => {
  if (sharedStream.subscribers.size) return;
  sharedStream.generation += 1;
  clearTimeout(sharedStream.retry);
  sharedStream.retry = null;
  sharedStream.connecting = false;
  sharedStream.source?.close();
  sharedStream.source = null;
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
    ensureSharedConnection();

    return () => {
      closed = true;
      if (timer) clearTimeout(timer);
      sharedStream.subscribers.delete(subscriber);
      releaseIfIdle();
    };
  }, [enabled, topicsKey, debounceMs]);
}
