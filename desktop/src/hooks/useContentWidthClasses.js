import { useCallback, useRef } from 'react';

// Width thresholds (px). The element gets a class `cw-ltN` while its content width is below N.
const BREAKPOINTS = [1200, 960, 900, 760, 680, 640, 560, 460];

/**
 * Mirrors an element's width as `cw-lt…` classes (used by premium.css and dashboardResponsive.css).
 *
 * Why not CSS container queries? `container-type` makes the element the containing block for every
 * `position: fixed` descendant, which would displace modal dialogs rendered inside a page. Plain classes have
 * no side effects, and the result is identical: layouts react to the real content width (sidebar open or collapsed).
 */
export const applyContentWidthClasses = (el, width) => {
  if (!el) return;
  BREAKPOINTS.forEach((bp) => el.classList.toggle(`cw-lt${bp}`, width < bp));
};

/**
 * Returns a callback ref. Attach it to the element: <div className="app-content" ref={contentRef}>.
 * A callback ref (not useEffect) so it also works when the element mounts later (after login / loading screens).
 */
export const useContentWidthRef = () => {
  const observer = useRef(null);
  return useCallback((el) => {
    if (observer.current) {
      observer.current.disconnect();
      observer.current = null;
    }
    if (!el) return;
    applyContentWidthClasses(el, el.clientWidth);
    if (typeof ResizeObserver === 'undefined') return;
    observer.current = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry) applyContentWidthClasses(el, entry.contentRect.width);
    });
    observer.current.observe(el);
  }, []);
};
