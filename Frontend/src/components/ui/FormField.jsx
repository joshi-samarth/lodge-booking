export default function FormField({
  label,
  required = false,
  error,
  helpText,
  children,
  className = '',
}) {
  return (
    <div className={`space-y-1.5 ${className}`}>
      {label && (
        <label className="block text-xs font-semibold text-[#1F3442] dark:text-[#F7F5F0] tracking-tight">
          {label}
          {required && <span className="text-rose-500 ml-0.5">*</span>}
        </label>
      )}
      {children}
      {helpText && !error && (
        <p className="text-[11px] text-[#38444B] dark:text-[#CDD5D8] mt-1">{helpText}</p>
      )}
      {error && (
        <p className="text-xs text-rose-600 dark:text-rose-400 font-medium mt-1 animate-fadeIn flex items-center gap-1">
          <svg className="w-3.5 h-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          {error}
        </p>
      )}
    </div>
  );
}
