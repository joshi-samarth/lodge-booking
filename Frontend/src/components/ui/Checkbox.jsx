import { forwardRef } from 'react';
import { Check } from 'lucide-react';

const Checkbox = forwardRef(
  (
    {
      id,
      checked,
      onChange,
      label,
      description,
      error,
      disabled = false,
      variant = 'default', // 'default' | 'card'
      className = '',
      ...props
    },
    ref
  ) => {
    const inputId = id || (label && typeof label === 'string' ? `cb-${label.toLowerCase().replace(/[^a-z0-9]/g, '-')}` : undefined);

    if (variant === 'card') {
      return (
        <label
          htmlFor={inputId}
          className={`group flex items-start gap-3.5 p-4 rounded-xl border text-left text-xs transition-all select-none ${
            disabled
              ? 'opacity-60 cursor-not-allowed bg-[#F7F5F0]/50 dark:bg-[#101A20]/50 border-[#DCD7CF] dark:border-[#40515A]'
              : checked
              ? 'bg-[#F7F5F0] dark:bg-[#243640] border-[#1F3442] dark:border-[#B77952] shadow-xs cursor-pointer'
              : 'bg-white dark:bg-[#1B2A32] border-[#DCD7CF] dark:border-[#40515A] hover:border-[#1F3442]/40 dark:hover:border-[#B77952]/40 cursor-pointer'
          } ${className}`}
        >
          <div className="pt-0.5 shrink-0">
            <input
              id={inputId}
              ref={ref}
              type="checkbox"
              checked={checked}
              onChange={onChange}
              disabled={disabled}
              className="sr-only peer"
              {...props}
            />
            <div
              className={`w-5 h-5 rounded-md flex items-center justify-center border transition-all ${
                checked
                  ? 'bg-[#1F3442] dark:bg-[#B77952] border-[#1F3442] dark:border-[#B77952] text-white dark:text-[#101A20]'
                  : 'bg-white dark:bg-[#101A20] border-[#DCD7CF] dark:border-[#40515A] text-transparent peer-focus:ring-2 peer-focus:ring-[#B77952]/40'
              }`}
              aria-hidden="true"
            >
              <Check className={`w-3.5 h-3.5 stroke-[2.5] ${checked ? 'opacity-100' : 'opacity-0'}`} />
            </div>
          </div>
          <div className="flex-1 min-w-0">
            {label && (
              <span className="block font-semibold text-xs sm:text-sm text-[#1F3442] dark:text-[#F7F5F0]">
                {label}
              </span>
            )}
            {description && (
              <span className="block text-[11px] text-[#38444B] dark:text-[#CDD5D8] mt-0.5 leading-relaxed">
                {description}
              </span>
            )}
            {error && <span className="block text-xs text-rose-600 font-medium mt-1">{error}</span>}
          </div>
        </label>
      );
    }

    return (
      <div className={`space-y-1 ${className}`}>
        <label
          htmlFor={inputId}
          className={`flex items-start gap-3 select-none text-xs ${
            disabled ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'
          }`}
        >
          <div className="pt-0.5 shrink-0">
            <input
              id={inputId}
              ref={ref}
              type="checkbox"
              checked={checked}
              onChange={onChange}
              disabled={disabled}
              className="sr-only peer"
              {...props}
            />
            <div
              className={`w-5 h-5 rounded-md flex items-center justify-center border transition-all ${
                checked
                  ? 'bg-[#1F3442] dark:bg-[#B77952] border-[#1F3442] dark:border-[#B77952] text-white dark:text-[#101A20]'
                  : 'bg-white dark:bg-[#101A20] border-[#DCD7CF] dark:border-[#40515A] text-transparent peer-focus:ring-2 peer-focus:ring-[#B77952]/40'
              }`}
              aria-hidden="true"
            >
              <Check className={`w-3.5 h-3.5 stroke-[2.5] ${checked ? 'opacity-100' : 'opacity-0'}`} />
            </div>
          </div>
          <div className="flex-1 min-w-0 pt-0.5">
            {label && (
              <span className="font-medium text-[#1F3442] dark:text-[#F7F5F0] leading-relaxed block">
                {label}
              </span>
            )}
            {description && (
              <span className="block text-[11px] text-[#38444B] dark:text-[#CDD5D8] mt-0.5 leading-relaxed">
                {description}
              </span>
            )}
          </div>
        </label>
        {error && <p className="text-xs text-rose-600 font-medium pl-8">{error}</p>}
      </div>
    );
  }
);

Checkbox.displayName = 'Checkbox';
export default Checkbox;
