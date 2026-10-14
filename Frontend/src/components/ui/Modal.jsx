import { useEffect } from 'react';
import { X } from 'lucide-react';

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
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 dark:bg-black/80 flex items-center justify-center p-4">
      <div
        className={`w-full ${maxWidth} bg-white dark:bg-[#1B2A32] rounded-xl shadow-xl border border-[#DCD7CF] dark:border-[#40515A] overflow-hidden transform transition-all text-[#1F3442] dark:text-[#F7F5F0]`}
        role="dialog"
        aria-modal="true"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#DCD7CF] dark:border-[#40515A] bg-[#F7F5F0]/70 dark:bg-[#243640]/70">
          <h3 className="text-base font-bold text-[#1F3442] dark:text-[#F7F5F0]">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            className="text-[#38444B] dark:text-[#CDD5D8] hover:text-[#1F3442] dark:hover:text-[#F7F5F0] p-1 rounded-lg hover:bg-[#F0EBE4] dark:hover:bg-[#243640] transition-colors cursor-pointer"
            aria-label="Close dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-6 max-h-[80vh] overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}
