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
    'inline-flex items-center justify-center rounded-lg px-4 py-2.5 min-h-10 text-xs font-semibold tracking-wide transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer';

  const variants = {
    // Primary: Deep Navy in Light Mode (#1F3442), Copper in Dark Mode (#B77952)
    primary:
      'bg-[#1F3442] text-white hover:bg-[#15232d] dark:bg-[#B77952] dark:text-[#101A20] dark:hover:bg-[#a66a45] focus:ring-[#1F3442]/30 dark:focus:ring-[#B77952]/40 shadow-xs',
    // Secondary: Soft surface with subtle border
    secondary:
      'bg-[#F0EBE4] text-[#1F3442] border border-[#DCD7CF] hover:bg-[#e4ddd4] dark:bg-[#243640] dark:text-[#F7F5F0] dark:border-[#40515A] dark:hover:bg-[#2e434f] focus:ring-[#1F3442]/20 dark:focus:ring-[#B77952]/20',
    // Accent/Copper: Warm boutique copper
    accent:
      'bg-[#B77952] text-white hover:bg-[#a66a45] dark:bg-[#D79B72] dark:text-[#101A20] dark:hover:bg-[#c98a5f] focus:ring-[#B77952]/30 shadow-xs',
    // Gold is aliased to copper for backward compatibility
    gold:
      'bg-[#B77952] text-white hover:bg-[#a66a45] dark:bg-[#D79B72] dark:text-[#101A20] dark:hover:bg-[#c98a5f] focus:ring-[#B77952]/30 shadow-xs',
    // Outline: Clean bordered button
    outline:
      'border border-[#DCD7CF] bg-white text-[#1F3442] hover:bg-[#F7F5F0] hover:border-[#1F3442] dark:border-[#40515A] dark:bg-[#1B2A32] dark:text-[#F7F5F0] dark:hover:bg-[#243640] dark:hover:border-[#D79B72] focus:ring-[#1F3442]/20 dark:focus:ring-[#D79B72]/20',
    // Ghost: Minimalist transparent button
    ghost:
      'bg-transparent text-[#1F3442] dark:text-[#F7F5F0] hover:bg-[#F0EBE4] dark:hover:bg-[#243640] focus:ring-[#1F3442]/20',
    // Danger: Error/cancellation actions
    danger:
      'bg-[#DC2626] text-white hover:bg-[#b91c1c] dark:bg-[#DC2626] dark:hover:bg-[#b91c1c] focus:ring-rose-500/30 shadow-xs',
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
            aria-hidden="true"
            className="animate-spin motion-reduce:animate-none -ml-1 mr-2 h-3.5 w-3.5 text-current"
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
