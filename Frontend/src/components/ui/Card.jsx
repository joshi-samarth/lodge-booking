export default function Card({
  children,
  className = '',
  header,
  footer,
  hoverable = false,
  ...props
}) {
  return (
    <div
      className={`bg-white dark:bg-[#1B2A32] rounded-xl border border-[#DCD7CF] dark:border-[#40515A] shadow-xs text-[#1F3442] dark:text-[#F7F5F0] transition-colors ${
        hoverable ? 'hover:shadow-md hover:border-[#B77952]/40 dark:hover:border-[#D79B72]/40 transition-all duration-200' : ''
      } ${className}`}
      {...props}
    >
      {header && (
        <div className="px-5 py-3.5 border-b border-[#DCD7CF] dark:border-[#40515A] font-semibold text-[#1F3442] dark:text-[#F7F5F0]">
          {header}
        </div>
      )}
      <div className="p-5 sm:p-6">{children}</div>
      {footer && (
        <div className="px-5 py-3.5 border-t border-[#DCD7CF] dark:border-[#40515A] bg-[#F7F5F0]/60 dark:bg-[#243640]/60 rounded-b-xl text-[#1F3442] dark:text-[#F7F5F0]">
          {footer}
        </div>
      )}
    </div>
  );
}
