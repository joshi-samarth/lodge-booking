import { useEffect } from 'react';

/**
 * While a fixed bottom action bar is on screen (small screens), reserve space under the
 * whole page so the bar never covers the last lines of the footer.
 * The matching rule lives in index.css (html.has-sticky-bar).
 */
export function useStickyBar(active) {
  useEffect(() => {
    if (!active) return undefined;
    const root = document.documentElement;
    root.classList.add('has-sticky-bar');
    return () => root.classList.remove('has-sticky-bar');
  }, [active]);
}
