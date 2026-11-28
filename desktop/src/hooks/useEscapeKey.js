import { useEffect } from 'react';

/**
 * Invoke `onEscape` when the Escape key is pressed while `enabled` is true.
 */
export const useEscapeKey = (enabled, onEscape) => {
  useEffect(() => {
    if (!enabled || typeof onEscape !== 'function') return undefined;

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onEscape();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [enabled, onEscape]);
};
