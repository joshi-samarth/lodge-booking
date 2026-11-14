import { forwardRef, useId } from 'react';
import FieldError from './FieldError.jsx';

const Select = forwardRef(({ label, id, error, options = [], className = '', ...props }, ref) => {
  const autoId = useId();
  const fieldId = id || autoId;
  const errorId = `${fieldId}-error`;

  return (
    <div className="space-y-1 w-full">
      {label && (
        <label htmlFor={fieldId} className="block text-xs font-semibold text-[#1F3442] dark:text-[#F7F5F0]">
          {label}
        </label>
      )}
      <select
        id={fieldId}
        ref={ref}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={error ? errorId : undefined}
        className={`w-full px-3.5 py-2.5 bg-white dark:bg-[#101A20] border rounded-lg text-[#1F3442] dark:text-[#F7F5F0] text-base sm:text-sm min-h-11 sm:min-h-10 cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#1F3442]/20 dark:focus:ring-[#B77952]/20 focus:border-[#1F3442] dark:focus:border-[#B77952] transition ${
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
      {error && (
        <FieldError id={errorId} className="text-xs text-[#DC2626] dark:text-rose-400 font-medium mt-1">
          {error}
        </FieldError>
      )}
    </div>
  );
});

Select.displayName = 'Select';
export default Select;
