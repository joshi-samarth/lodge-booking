import { forwardRef, useId } from 'react';
import FieldError from './FieldError.jsx';

const Textarea = forwardRef(({ label, id, error, helperText, rows = 3, className = '', ...props }, ref) => {
  const autoId = useId();
  const fieldId = id || autoId;
  const errorId = `${fieldId}-error`;
  const helpId = `${fieldId}-help`;
  const describedBy = error ? errorId : helperText ? helpId : undefined;

  return (
    <div className="space-y-1 w-full">
      {label && (
        <label htmlFor={fieldId} className="block text-xs font-semibold text-[#1F3442] dark:text-[#F7F5F0]">
          {label}
        </label>
      )}
      <textarea
        id={fieldId}
        ref={ref}
        rows={rows}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={describedBy}
        className={`w-full px-3.5 py-2.5 bg-white dark:bg-[#101A20] border rounded-lg text-[#1F3442] dark:text-[#F7F5F0] placeholder-[#38444B]/50 dark:placeholder-[#CDD5D8]/50 text-base sm:text-sm leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#1F3442]/20 dark:focus:ring-[#B77952]/20 focus:border-[#1F3442] dark:focus:border-[#B77952] transition ${
          error ? 'border-[#DC2626] focus:ring-rose-500' : 'border-[#DCD7CF] dark:border-[#40515A]'
        } ${className}`}
        {...props}
      />
      {error && (
        <FieldError id={errorId} className="text-xs text-[#DC2626] dark:text-rose-400 font-medium mt-1">
          {error}
        </FieldError>
      )}
      {helperText && !error && (
        <p id={helpId} className="text-xs text-[#38444B] dark:text-[#CDD5D8] mt-1">
          {helperText}
        </p>
      )}
    </div>
  );
});

Textarea.displayName = 'Textarea';
export default Textarea;
