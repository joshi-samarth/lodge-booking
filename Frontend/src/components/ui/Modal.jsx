import { useEffect } from 'react';

export default function Modal({ isOpen, onClose, title, children, maxWidth = 'max-w-xl' }) {
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 dark:bg-black/80 backdrop-blur-xs flex items-center justify-center p-4">
      <div
        className={`w-full ${maxWidth} bg-white dark:bg-[#202B26] rounded-2xl shadow-2xl border border-slate-100 dark:border-[#394940] overflow-hidden transform transition-all`}
        role="dialog"
        aria-modal="true"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-[#394940] bg-slate-50/50 dark:bg-[#101A16]/50">
          <h3 className="text-lg font-bold text-slate-900 dark:text-[#F4F1EA]">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 dark:text-[#B8C4BB] hover:text-slate-600 dark:hover:text-[#F4F1EA] p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-[#29362F] transition-colors"
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
        <div className="p-6 max-h-[80vh] overflow-y-auto text-slate-900 dark:text-[#F4F1EA]">{children}</div>
      </div>
    </div>
  );
}
