import { forwardRef } from 'react';

const Textarea = forwardRef(({ label, error, rows = 3, className = '', ...props }, ref) => {
  return (
    <div className="space-y-1.5 w-full">
      {label && <label className="block text-xs font-semibold text-slate-700 dark:text-[#F4F1EA] uppercase tracking-wide">{label}</label>}
      <textarea
        ref={ref}
        rows={rows}
        className={`w-full px-3.5 py-2.5 bg-slate-50 dark:bg-[#151D1A] border rounded-xl text-slate-900 dark:text-[#F4F1EA] placeholder-slate-400 dark:placeholder-[#B8C4BB]/50 text-sm focus:outline-none focus:ring-2 focus:ring-[#23473D] dark:focus:ring-[#6EAA8D] focus:bg-white dark:focus:bg-[#151D1A] transition-all ${
          error ? 'border-red-300 dark:border-rose-500/50 focus:ring-red-500 bg-red-50/20' : 'border-slate-200 dark:border-[#394940] hover:border-slate-300 dark:hover:border-[#6EAA8D]/40'
        } ${className}`}
        {...props}
      />
      {error && <p className="text-xs text-red-600 dark:text-rose-400 font-medium mt-1">{error}</p>}
    </div>
  );
});

Textarea.displayName = 'Textarea';
export default Textarea;
