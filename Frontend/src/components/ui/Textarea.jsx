import { forwardRef } from 'react';

const Textarea = forwardRef(({ label, error, rows = 3, className = '', ...props }, ref) => {
  return (
    <div className="space-y-1 w-full">
      {label && <label className="block text-xs font-semibold text-[#1F3442] dark:text-[#F7F5F0]">{label}</label>}
      <textarea
        ref={ref}
        rows={rows}
        className={`w-full px-3.5 py-2.5 bg-white dark:bg-[#101A20] border rounded-lg text-[#1F3442] dark:text-[#F7F5F0] placeholder-[#38444B]/50 dark:placeholder-[#CDD5D8]/50 text-sm sm:text-xs leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#1F3442]/20 dark:focus:ring-[#B77952]/20 focus:border-[#1F3442] dark:focus:border-[#B77952] transition ${
          error ? 'border-[#DC2626] focus:ring-rose-500' : 'border-[#DCD7CF] dark:border-[#40515A]'
        } ${className}`}
        {...props}
      />
      {error && <p className="text-[11px] text-[#DC2626] dark:text-rose-400 font-medium mt-1">{error}</p>}
    </div>
  );
});

Textarea.displayName = 'Textarea';
export default Textarea;
