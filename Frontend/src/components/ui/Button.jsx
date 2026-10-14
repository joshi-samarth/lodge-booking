export default function Button({
  children,
  type = 'button',
  variant = 'primary',
  isLoading = false,
  disabled = false,
  className = '',
  ...props
}) {
  const baseStyles =
    'inline-flex items-center justify-center rounded-xl px-4 py-2.5 text-sm font-semibold transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-offset-1 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer active:scale-[0.99]';

  const variants = {
    primary:
      'bg-[#23473D] text-[#FAF8F4] hover:bg-[#19342C] dark:bg-[#6EAA8D] dark:text-[#101A16] dark:hover:bg-[#5b957b] focus:ring-[#23473D]/40 dark:focus:ring-[#6EAA8D]/40 shadow-sm shadow-[#23473D]/20',
    secondary:
      'bg-[#EDE6DB] text-[#252A27] hover:bg-[#E2D8C9] dark:bg-[#29362F] dark:text-[#F4F1EA] dark:hover:bg-[#34443b] focus:ring-[#EDE6DB] dark:focus:ring-[#29362F]',
    gold:
      'bg-[#B78A50] text-white hover:bg-[#A0743B] dark:bg-[#D4AC73] dark:text-[#101A16] dark:hover:bg-[#c49a5e] focus:ring-[#B78A50]/40 shadow-sm shadow-[#B78A50]/20',
    outline:
      'border border-[#EDE6DB] dark:border-[#394940] bg-white dark:bg-[#202B26] text-[#252A27] dark:text-[#F4F1EA] hover:bg-[#FAF8F4] dark:hover:bg-[#29362F] hover:border-[#B78A50] dark:hover:border-[#D4AC73] focus:ring-[#B78A50]/30',
    ghost:
      'bg-transparent text-[#252A27] dark:text-[#F4F1EA] hover:bg-[#EDE6DB]/50 dark:hover:bg-[#29362F]/50 focus:ring-[#EDE6DB]',
    danger:
      'bg-rose-600 text-white hover:bg-rose-700 dark:bg-rose-700 dark:hover:bg-rose-600 focus:ring-rose-500/30 shadow-sm shadow-rose-200 dark:shadow-none',
  };

  return (
    <button
      type={type}
      disabled={disabled || isLoading}
      className={`${baseStyles} ${variants[variant] || variants.primary} ${className}`}
      {...props}
    >
      {isLoading ? (
        <>
          <svg
            className="animate-spin -ml-1 mr-2 h-4 w-4 text-current"
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 24 24"
          >
            <circle
              className="opacity-25"
              cx="12"
              cy="12"
              r="10"
              stroke="currentColor"
              strokeWidth="4"
            ></circle>
            <path
              className="opacity-75"
              fill="currentColor"
              d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
            ></path>
          </svg>
          <span>Processing...</span>
        </>
      ) : (
        children
      )}
    </button>
  );
}
