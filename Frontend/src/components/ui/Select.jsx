import { forwardRef } from 'react';

const Select = forwardRef(({ label, error, options = [], className = '', ...props }, ref) => {
  return (
    <div className="space-y-1 w-full">
      {label && <label className="block text-xs font-semibold text-[#1F3442] dark:text-[#F7F5F0]">{label}</label>}
      <select
        ref={ref}
        className={`w-full px-3.5 py-2.5 bg-white dark:bg-[#101A20] border rounded-lg text-[#1F3442] dark:text-[#F7F5F0] text-sm sm:text-xs min-h-[40px] focus:outline-none focus:ring-2 focus:ring-[#1F3442]/20 dark:focus:ring-[#B77952]/20 focus:border-[#1F3442] dark:focus:border-[#B77952] transition ${
          error ? 'border-[#DC2626] focus:ring-rose-500' : 'border-[#DCD7CF] dark:border-[#40515A]'
        } ${className}`}
        {...props}
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value} className="bg-white dark:bg-[#1B2A32] text-[#1F3442] dark:text-[#F7F5F0]">
            {opt.label}
          </option>
        ))}
      </select>
      {error && <p className="text-[11px] text-[#DC2626] dark:text-rose-400 font-medium mt-1">{error}</p>}
    </div>
  );
});

Select.displayName = 'Select';
export default Select;
