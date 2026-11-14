import { forwardRef, useId } from 'react';
import FieldError from './FieldError.jsx';

const Input = forwardRef(
  ({ label, id, error, helperText, className = '', required, ...props }, ref) => {
    const autoId = useId();
    const inputId = id || autoId;
    const errorId = `${inputId}-error`;
    const helpId = `${inputId}-help`;
    const describedBy = error ? errorId : helperText ? helpId : undefined;

    return (
      <div className="space-y-1">
        {label && (
          <label htmlFor={inputId} className="block text-xs font-semibold text-[#1F3442] dark:text-[#F7F5F0]">
            {label}
          </label>
        )}
        <input  
          id={inputId}
          ref={ref}
          required={required}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={describedBy}
          className={`block w-full rounded-lg border px-3.5 py-2.5 text-base sm:text-sm min-h-11 sm:min-h-10 text-[#1F3442] dark:text-[#F7F5F0] placeholder-[#38444B]/50 dark:placeholder-[#CDD5D8]/50 bg-white dark:bg-[#101A20] border-[#DCD7CF] dark:border-[#40515A] focus:outline-none focus:ring-2 transition ${
            error
              ? 'border-rose-400 dark:border-rose-500/60 focus:border-rose-500 focus:ring-rose-500/20'
              : 'focus:border-[#1F3442] dark:focus:border-[#B77952] focus:ring-[#1F3442]/15 dark:focus:ring-[#B77952]/20'
          } ${className}`}
          {...props}
        />
        {error && (
          <FieldError id={errorId} className="text-xs text-[#DC2626] dark:text-rose-400 mt-1">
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
  }
);

Input.displayName = 'Input';

export default Input;
