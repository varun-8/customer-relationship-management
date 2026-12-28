import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { apiClient } from '../api/client';

/**
 * Parses complete SSE blocks separated by blank lines from a text buffer.
 * Returns parsed `change` events and any trailing partial block to retain.
 */
function parseSseChunk(buffer) {
  const normalized = buffer.replace(/\r\n/g, '\n');
  const blocks = normalized.split('\n\n');
  const remainder = blocks.pop() || '';
  const events = [];

  for (const block of blocks) {
    if (!block.trim()) continue;
    let eventName = 'message';
    const dataLines = [];
    for (const rawLine of block.split('\n')) {
      if (!rawLine || rawLine.startsWith(':')) continue;
      if (rawLine.startsWith('event:')) {
        eventName = rawLine.slice(6).trim();
      } else if (rawLine.startsWith('data:')) {
        dataLines.push(rawLine.slice(5).trim());
      }
    }
    if (eventName !== 'change' || dataLines.length === 0) continue;
    try {
      const payload = JSON.parse(dataLines.join('\n'));
      events.push({ topic: payload?.topic || 'general', data: payload });
    } catch {
      // Ignore malformed SSE payloads and keep stream alive
    }
  }

  return { events, remainder };
}

/**
 * Lightweight foreground-only `/api/events` SSE listener for React Native (no browser EventSource).
 * Uses XMLHttpRequest progressive streaming, pauses automatically in background,
 * reconnects with exponential backoff, and debounces burst events.
 * Existing polling timers remain the safe fallback if SSE is unsupported or dropped.
 */
export function useLiveEvents(onEvent, { enabled = true, debounceMs = 450 } = {}) {
  const onEventRef = useRef(onEvent);

  useEffect(() => {
    onEventRef.current = onEvent;
  }, [onEvent]);

  useEffect(() => {
    if (!enabled || typeof XMLHttpRequest === 'undefined') return undefined;

    let stopped = false;
    let xhr = null;
    let reconnectTimer = null;
    let debounceTimer = null;
    let backoffMs = 2000;
    const pendingTopics = new Set();

    const clearTimers = () => {
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      if (debounceTimer) {
        clearTimeout(debounceTimer);
        debounceTimer = null;
      }
    };

    const closeStream = () => {
      if (xhr) {
        const active = xhr;
        xhr = null;
        try {
          active.onreadystatechange = null;
          active.onprogress = null;
          active.onerror = null;
          active.onloadend = null;
          active.abort();
        } catch {
          // Ignore abort errors during teardown
        }
      }
    };

    const scheduleFlush = (topic) => {
      pendingTopics.add(topic);
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        if (stopped || pendingTopics.size === 0) return;
        const topics = Array.from(pendingTopics);
        pendingTopics.clear();
        if (typeof onEventRef.current === 'function') {
          onEventRef.current(topics);
        }
      }, debounceMs);
    };

    const scheduleReconnect = () => {
      if (stopped || AppState.currentState !== 'active' || reconnectTimer) return;
      const delay = backoffMs;
      backoffMs = Math.min(backoffMs * 1.8, 30000);
      reconnectTimer = setTimeout(() => {
        reconnectTimer = null;
        connect();
      }, delay);
    };

    const connect = async () => {
      if (stopped || AppState.currentState !== 'active') return;
      closeStream();

      try {
        const [base, token] = await Promise.all([apiClient.getApiBase(), apiClient.getToken()]);
        if (stopped || AppState.currentState !== 'active' || !base || !token) return;

        const cleanBase = String(base).replace(/\/+$/, '');
        const response = await fetch(`${cleanBase}/events/ticket`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
          redirect: 'error',
        });
        if (response.status === 401 || response.status === 403) return;
        if (!response.ok) throw new Error('Live updates unavailable');
        const { ticket } = await response.json();
        if (stopped || xhr || AppState.currentState !== 'active') return;
        const url = `${cleanBase}/events?ticket=${encodeURIComponent(ticket)}`;
        const req = new XMLHttpRequest();
        let lastIndex = 0;
        let buffer = '';

        xhr = req;
        req.open('GET', url, true);
        req.setRequestHeader('Accept', 'text/event-stream');
        req.setRequestHeader('Cache-Control', 'no-cache');

        const consumeResponse = () => {
          if (stopped || xhr !== req) return;
          const text = typeof req.responseText === 'string' ? req.responseText : '';
          if (text.length <= lastIndex) return;
          const delta = text.slice(lastIndex);
          lastIndex = text.length;
          // Guard against unbounded memory growth on long-running shifts: recycle after ~256 KB
          if (lastIndex > 262144) {
            closeStream();
            backoffMs = 2000;
            scheduleReconnect();
            return;
          }
          buffer += delta;
          const { events, remainder } = parseSseChunk(buffer);
          buffer = remainder;
          if (events.length > 0) {
            backoffMs = 2000;
            for (const evt of events) {
              scheduleFlush(evt.topic);
            }
          }
        };

        req.onprogress = consumeResponse;
        req.onreadystatechange = () => {
          if (stopped || xhr !== req) return;
          if (req.readyState === 2 && req.status >= 200 && req.status < 300) {
            backoffMs = 2000;
          } else if (req.readyState === 3) {
            consumeResponse();
          } else if (req.readyState === 4) {
            xhr = null;
            if (req.status === 401 || req.status === 403) {
              // Do not hammer the server with an expired/revoked token
              return;
            }
            scheduleReconnect();
          }
        };
        req.onerror = () => {
          if (stopped || xhr !== req) return;
          xhr = null;
          scheduleReconnect();
        };
        req.send();
      } catch {
        scheduleReconnect();
      }
    };

    if (AppState.currentState === 'active') {
      connect();
    }

    const appStateSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        backoffMs = 2000;
        connect();
      } else {
        clearTimers();
        closeStream();
      }
    });

    return () => {
      stopped = true;
      appStateSub.remove();
      clearTimers();
      closeStream();
    };
  }, [enabled, debounceMs]);
}
