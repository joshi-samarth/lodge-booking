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
    'inline-flex items-center justify-center rounded-lg px-4 py-2.5 min-h-10 text-xs font-semibold tracking-wide transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 focus-visible:ring-offset-surface disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer';

  const variants = {
    primary:
      'bg-primary text-primary-foreground hover:bg-action-hover focus-visible:ring-ring shadow-xs',
    secondary:
      'bg-secondary text-secondary-foreground border border-border hover:bg-background focus-visible:ring-ring',
    accent: 'bg-accent text-accent-foreground hover:bg-accent-hover focus-visible:ring-ring shadow-xs',
    gold: 'bg-accent text-accent-foreground hover:bg-accent-hover focus-visible:ring-ring shadow-xs',
    outline:
      'border border-border bg-surface text-foreground hover:bg-background hover:border-accent focus-visible:ring-ring',
    ghost:
      'bg-transparent text-foreground hover:bg-surface-secondary focus-visible:ring-ring',
    danger:
      'bg-destructive text-destructive-foreground hover:bg-[#b91c1c] focus-visible:ring-ring shadow-xs',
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
