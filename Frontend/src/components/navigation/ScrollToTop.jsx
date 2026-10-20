import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

/**
 * ScrollToTop automatically resets the scroll position to the top of the viewport
 * whenever the route pathname changes, across both public pages and scrollable admin layouts.
 * If a hash anchor is provided (e.g. #facilities), it smoothly scrolls to that element.
 */
export default function ScrollToTop() {
  const { pathname, hash } = useLocation();

  useEffect(() => {
    // If navigating to an anchor hash on the same or new page
    if (hash) {
      const elementId = hash.replace('#', '');
      const element = document.getElementById(elementId);
      if (element) {
        element.scrollIntoView({ behavior: 'smooth' });
        return;
      }
    }

    // 1. Reset standard browser window scroll position
    window.scrollTo({
      top: 0,
      left: 0,
      behavior: 'instant',
    });

    // 2. Reset any overflow container (such as admin <main> or public layout container)
    const scrollContainers = document.querySelectorAll(
      'main, [class*="overflow-y-auto"], [class*="overflow-auto"]'
    );
    scrollContainers.forEach((container) => {
      if (container && container.scrollTop > 0) {
        container.scrollTop = 0;
      }
    });
  }, [pathname, hash]);

  return null;
}
