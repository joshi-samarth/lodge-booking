import { useEffect, useRef, useId } from 'react';
import { X } from 'lucide-react';

const FOCUSABLE =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Accessible dialog. Behaviour:
 * - Escape or backdrop click closes it
 * - focus moves into the dialog on open, is kept inside while open, and returns to the trigger on close
 * - page behind does not scroll
 * - on phones it sits at the bottom as a sheet and never exceeds the viewport height
 */
export default function Modal({ isOpen, onClose, title, children, maxWidth = 'max-w-xl' }) {
  const dialogRef = useRef(null);
  const onCloseRef = useRef(onClose);
  const titleId = useId();

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!isOpen) return undefined;

    const previouslyFocused = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const dialog = dialogRef.current;
    const first = dialog?.querySelector(FOCUSABLE);
    (first || dialog)?.focus();

    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCloseRef.current?.();
        return;
      }
      if (e.key !== 'Tab' || !dialog) return;
      const items = Array.from(dialog.querySelectorAll(FOCUSABLE)).filter((el) => el.offsetParent !== null);
      if (items.length === 0) {
        e.preventDefault();
        return;
      }
      const firstEl = items[0];
      const lastEl = items[items.length - 1];
      if (e.shiftKey && document.activeElement === firstEl) {
        e.preventDefault();
        lastEl.focus();
      } else if (!e.shiftKey && document.activeElement === lastEl) {
        e.preventDefault();
        firstEl.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);

    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
      if (previouslyFocused instanceof HTMLElement) previouslyFocused.focus();
    };
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
      <button
        type="button"
        aria-label="Close dialog"
        tabIndex={-1}
        onClick={onClose}
        className="absolute inset-0 cursor-default bg-black/60 dark:bg-black/80"
      />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={`relative flex max-h-[92dvh] w-full ${maxWidth} flex-col overflow-hidden rounded-t-2xl border border-[#DCD7CF] bg-white text-[#1F3442] shadow-xl focus:outline-none dark:border-[#40515A] dark:bg-[#1B2A32] dark:text-[#F7F5F0] sm:max-h-[90dvh] sm:rounded-xl`}
      >
        <div className="flex shrink-0 items-center justify-between border-b border-[#DCD7CF] bg-[#F7F5F0]/70 px-5 py-4 dark:border-[#40515A] dark:bg-[#243640]/70 sm:px-6">
          <h3 id={titleId} className="text-base font-bold text-[#1F3442] dark:text-[#F7F5F0]">
            {title}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg text-[#38444B] transition-colors hover:bg-[#F0EBE4] hover:text-[#1F3442] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B77952] dark:text-[#CDD5D8] dark:hover:bg-[#243640] dark:hover:text-[#F7F5F0]"
            aria-label="Close dialog"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-5 sm:p-6" style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}>
          {children}
        </div>
      </div>
    </div>
  );
}
