import { useEffect, useRef } from 'react';

/**
 * Inline validation message that scrolls itself into view when it appears or changes.
 * When several fields fail at once only the first one in the page scrolls, so the guest lands on the
 * first thing to fix. Does nothing when the message is already visible. Respects reduced motion.
 */
export default function FieldError({ id, className = '', children }) {
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const frame = requestAnimationFrame(() => {
      if (document.querySelector('[data-field-error]') !== el) return;
      const rect = el.getBoundingClientRect();
      if (rect.top >= 120 && rect.bottom <= window.innerHeight - 16) return;
      const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
      el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
    });
    return () => cancelAnimationFrame(frame);
  }, [children]);

  return (
    <p ref={ref} id={id} role="alert" data-field-error="" className={className}>
      {children}
    </p>
  );
}
