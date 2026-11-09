import { forwardRef } from 'react';
import { withOverrides } from '../../utils/classNames.js';

const Input = forwardRef(
  ({ label, id, error, helperText, className = '', labelClassName = '', ...props }, ref) => {
    return (
      <div className="space-y-1">
        {label && (
          <label htmlFor={id} className={withOverrides('block text-xs font-semibold text-[#1F3442] dark:text-[#F7F5F0]', labelClassName)}>
            {label}
          </label>
        )}
        <input
          id={id}
          ref={ref}
          className={withOverrides(
            `block w-full rounded-lg border px-3.5 py-2.5 text-sm sm:text-xs min-h-[40px] text-[#1F3442] dark:text-[#F7F5F0] placeholder-[#38444B]/50 dark:placeholder-[#CDD5D8]/50 bg-white dark:bg-[#101A20] border-[#DCD7CF] dark:border-[#40515A] focus:outline-none focus:ring-2 transition ${
              error
                ? 'border-rose-300 dark:border-rose-500/50 focus:border-rose-500 focus:ring-rose-500/20'
                : 'focus:border-[#1F3442] dark:focus:border-[#B77952] focus:ring-[#1F3442]/15 dark:focus:ring-[#B77952]/20'
            }`,
            className
          )}
          {...props}
        />
        {error && <p className="text-[11px] text-[#DC2626] dark:text-rose-400 mt-1">{error}</p>}
        {helperText && !error && <p className="text-[11px] text-[#38444B] dark:text-[#CDD5D8] mt-1">{helperText}</p>}
      </div>
    );
  }
);

Input.displayName = 'Input';

export default Input;
