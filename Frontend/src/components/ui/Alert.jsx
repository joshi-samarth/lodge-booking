import { useEffect, useRef } from 'react';
import { CheckCircle2, AlertCircle, AlertTriangle, Info, X } from 'lucide-react';

export default function Alert({
  type = 'error',
  variant,
  title,
  message,
  children,
  action,
  onClose,
  className = '',
  autoScroll = true,
}) {
  const alertType = variant || type;
  const rootRef = useRef(null);
  const hasContent = Boolean(message || children || title);

  // A message the guest cannot see might as well not exist: when an alert appears (or its text changes) and is
  // not fully visible below the sticky header, bring it into view. Respects reduced motion.
  useEffect(() => {
    const el = rootRef.current;
    if (!autoScroll || !hasContent || !el) return undefined;
    const frame = requestAnimationFrame(() => {
      const rect = el.getBoundingClientRect();
      const headerOffset = 88;
      const fullyVisible = rect.top >= headerOffset && rect.bottom <= window.innerHeight;
      if (fullyVisible) return;
      const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
      el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
    });
    return () => cancelAnimationFrame(frame);
  }, [message, title, alertType, autoScroll, hasContent]);
  if (!message && !children && !title) return null;

  const typeConfig = {
    error: {
      icon: AlertCircle,
      role: 'alert',
      ariaLive: 'assertive',
      iconClass: 'text-rose-600 dark:text-rose-400',
      containerClass:
        'bg-rose-50 dark:bg-rose-950/50 text-rose-900 dark:text-rose-100 border-rose-200 dark:border-rose-900/70',
    },
    danger: {
      icon: AlertCircle,
      role: 'alert',
      ariaLive: 'assertive',
      iconClass: 'text-rose-600 dark:text-rose-400',
      containerClass:
        'bg-rose-50 dark:bg-rose-950/50 text-rose-900 dark:text-rose-100 border-rose-200 dark:border-rose-900/70',
    },
    success: {
      icon: CheckCircle2,
      role: 'status',
      ariaLive: 'polite',
      iconClass: 'text-emerald-600 dark:text-emerald-400',
      containerClass:
        'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-900 dark:text-emerald-100 border-emerald-200 dark:border-emerald-800/70',
    },
    warning: {
      icon: AlertTriangle,
      role: 'alert',
      ariaLive: 'polite',
      iconClass: 'text-amber-600 dark:text-amber-400',
      containerClass:
        'bg-amber-50 dark:bg-amber-950/50 text-amber-900 dark:text-amber-100 border-amber-200 dark:border-amber-800/70',
    },
    info: {
      icon: Info,
      role: 'status',
      ariaLive: 'polite',
      iconClass: 'text-[#B77952] dark:text-[#D79B72]',
      containerClass:
        'bg-[#F7F5F0] dark:bg-[#1B2A32] text-[#1F3442] dark:text-[#F7F5F0] border-[#DCD7CF] dark:border-[#40515A]',
    },
  };

  const current = typeConfig[alertType] || typeConfig.error;
  const Icon = current.icon;

  return (
    <div
      ref={rootRef}
      role={current.role}
      aria-live={current.ariaLive}
      className={`p-3.5 sm:p-4 rounded-xl border text-xs sm:text-sm font-medium flex items-start gap-3 scroll-mt-24 transition-colors ${current.containerClass} ${className}`}
    >
      <Icon className={`w-5 h-5 shrink-0 mt-0.5 ${current.iconClass}`} aria-hidden="true" />
      <div className="flex-1 min-w-0">
        {title && <h4 className="font-bold text-xs uppercase tracking-wider mb-0.5">{title}</h4>}
        <div className="leading-relaxed">{message || children}</div>
        {action && <div className="mt-2.5 pt-1">{action}</div>}
      </div>
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          aria-label="Dismiss alert"
          className="p-1 rounded-md text-current opacity-70 hover:opacity-100 hover:bg-black/5 dark:hover:bg-white/5 transition-opacity shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      )}
    </div>
  );
}

