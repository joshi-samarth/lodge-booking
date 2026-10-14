import { forwardRef } from 'react';

const Input = forwardRef(
  ({ label, id, error, helperText, className = '', ...props }, ref) => {
    return (
      <div className="space-y-1">
        {label && (
          <label htmlFor={id} className="block text-sm font-medium text-slate-700 dark:text-[#F4F1EA]">
            {label}
          </label>
        )}
        <input
          id={id}
          ref={ref}
          className={`block w-full rounded-lg border px-3.5 py-2 text-sm text-slate-900 dark:text-[#F4F1EA] placeholder-slate-400 dark:placeholder-[#B8C4BB]/50 bg-white dark:bg-[#151D1A] border-slate-300 dark:border-[#394940] focus:outline-none focus:ring-2 transition ${
            error
              ? 'border-rose-300 dark:border-rose-500/50 focus:border-rose-500 focus:ring-rose-500/20'
              : 'focus:border-[#23473D] dark:focus:border-[#6EAA8D] focus:ring-[#23473D]/20 dark:focus:ring-[#6EAA8D]/20'
          } ${className}`}
          {...props}
        />
        {error && <p className="text-xs text-rose-600 dark:text-rose-400 mt-1">{error}</p>}
        {helperText && !error && <p className="text-xs text-slate-500 dark:text-[#B8C4BB] mt-1">{helperText}</p>}
      </div>
    );
  }
);

Input.displayName = 'Input';

export default Input;
