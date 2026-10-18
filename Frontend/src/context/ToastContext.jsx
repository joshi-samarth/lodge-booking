import { createContext, useContext, useState, useCallback } from 'react';
import { CheckCircle2, AlertCircle, AlertTriangle, Info, X } from 'lucide-react';

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const removeToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(({ type = 'info', message, title, duration }) => {
    const id = `${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
    const defaultDuration = type === 'error' ? 8000 : type === 'warning' ? 6000 : 4000;
    const finalDuration = duration !== undefined ? duration : defaultDuration;

    const newToast = { id, type, message, title, duration: finalDuration };

    setToasts((prev) => [...prev, newToast]);

    if (finalDuration > 0) {
      setTimeout(() => {
        removeToast(id);
      }, finalDuration);
    }

    return id;
  }, [removeToast]);

  const toast = {
    success: (message, options = {}) => showToast({ ...options, type: 'success', message }),
    error: (message, options = {}) => showToast({ ...options, type: 'error', message }),
    warning: (message, options = {}) => showToast({ ...options, type: 'warning', message }),
    info: (message, options = {}) => showToast({ ...options, type: 'info', message }),
    dismiss: removeToast,
  };

  const typeConfig = {
    success: {
      icon: CheckCircle2,
      role: 'status',
      ariaLive: 'polite',
      iconClass: 'text-emerald-600 dark:text-emerald-400',
      containerClass:
        'bg-emerald-50 dark:bg-emerald-950/90 text-emerald-950 dark:text-emerald-100 border-emerald-300 dark:border-emerald-700/80 shadow-emerald-900/10',
    },
    error: {
      icon: AlertCircle,
      role: 'alert',
      ariaLive: 'assertive',
      iconClass: 'text-rose-600 dark:text-rose-400',
      containerClass:
        'bg-rose-50 dark:bg-rose-950/90 text-rose-950 dark:text-rose-100 border-rose-300 dark:border-rose-800/80 shadow-rose-900/10',
    },
    warning: {
      icon: AlertTriangle,
      role: 'alert',
      ariaLive: 'assertive',
      iconClass: 'text-amber-600 dark:text-amber-400',
      containerClass:
        'bg-amber-50 dark:bg-amber-950/90 text-amber-950 dark:text-amber-100 border-amber-300 dark:border-amber-700/80 shadow-amber-900/10',
    },
    info: {
      icon: Info,
      role: 'status',
      ariaLive: 'polite',
      iconClass: 'text-[#B77952] dark:text-[#D79B72]',
      containerClass:
        'bg-[#F7F5F0] dark:bg-[#1B2A32] text-[#1F3442] dark:text-[#F7F5F0] border-[#C7B6A0] dark:border-[#40515A] shadow-black/10',
    },
  };

  return (
    <ToastContext.Provider value={{ toast, showToast, removeToast }}>
      {children}
      {/* Toast Viewport Container - High z-index to always stay above modals, sheets, and headers */}
      <div
        aria-live="polite"
        className="fixed top-4 right-4 sm:top-5 sm:right-5 z-[99999] pointer-events-none flex flex-col gap-2.5 max-w-[calc(100vw-2rem)] sm:max-w-md w-full"
      >
        {toasts.map((t) => {
          const config = typeConfig[t.type] || typeConfig.info;
          const Icon = config.icon;

          return (
            <div
              key={t.id}
              role={config.role}
              aria-live={config.ariaLive}
              className={`pointer-events-auto rounded-xl border p-4 shadow-xl flex items-start gap-3 transition-all duration-200 animate-in fade-in slide-in-from-top-2 ${config.containerClass}`}
            >
              <Icon className={`w-5 h-5 shrink-0 mt-0.5 ${config.iconClass}`} aria-hidden="true" />
              <div className="flex-1 min-w-0">
                {t.title && (
                  <h4 className="font-bold text-xs uppercase tracking-wider mb-0.5">
                    {t.title}
                  </h4>
                )}
                <div className="text-xs sm:text-sm font-medium leading-relaxed break-words">
                  {t.message}
                </div>
              </div>
              <button
                type="button"
                onClick={() => removeToast(t.id)}
                aria-label="Close notification"
                className="p-1 rounded-md opacity-70 hover:opacity-100 hover:bg-black/5 dark:hover:bg-white/5 transition-opacity shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return context;
}
