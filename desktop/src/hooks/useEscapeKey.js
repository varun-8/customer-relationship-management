import { useEffect, useRef } from 'react';

// Module-level LIFO stack so pressing Escape only closes the topmost active modal.
const escapeStack = [];

const handleGlobalEscape = (e) => {
  if (e.key !== 'Escape' || escapeStack.length === 0) return;
  const top = escapeStack[escapeStack.length - 1];
  if (typeof top?.current === 'function') {
    e.preventDefault();
    e.stopPropagation();
    top.current();
  }
};

let listenerAttached = false;
const syncListener = () => {
  if (typeof window === 'undefined') return;
  if (escapeStack.length > 0 && !listenerAttached) {
    window.addEventListener('keydown', handleGlobalEscape, true);
    listenerAttached = true;
  } else if (escapeStack.length === 0 && listenerAttached) {
    window.removeEventListener('keydown', handleGlobalEscape, true);
    listenerAttached = false;
  }
};

export const hasActiveEscapeHandler = () => escapeStack.length > 0;

/**
 * Invoke `onEscape` when Escape is pressed while `enabled` is true.
 * Uses a LIFO stack so nested dialogs close one at a time from top to bottom.
 */
export const useEscapeKey = (enabled, onEscape) => {
  const fnRef = useRef(onEscape);
  fnRef.current = onEscape;

  useEffect(() => {
    if (!enabled || typeof fnRef.current !== 'function') return undefined;
    escapeStack.push(fnRef);
    syncListener();
    return () => {
      const idx = escapeStack.lastIndexOf(fnRef);
      if (idx !== -1) escapeStack.splice(idx, 1);
      syncListener();
    };
  }, [enabled]);
};
