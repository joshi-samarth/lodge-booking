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
      className={`bg-white dark:bg-[#202B26] rounded-2xl border border-[#EDE6DB] dark:border-[#394940] shadow-xs text-[#252A27] dark:text-[#F4F1EA] ${
        hoverable ? 'hover:shadow-lg hover:border-[#B78A50]/50 dark:hover:border-[#D4AC73]/50 transition-all duration-300' : ''
      } ${className}`}
      {...props}
    >
      {header && (
        <div className="px-6 py-4 border-b border-[#EDE6DB]/60 dark:border-[#394940] font-semibold text-[#252A27] dark:text-[#F4F1EA]">
          {header}
        </div>
      )}
      <div className="p-6">{children}</div>
      {footer && (
        <div className="px-6 py-4 border-t border-[#EDE6DB]/60 dark:border-[#394940] bg-[#FAF8F4]/50 dark:bg-[#101A16]/50 rounded-b-2xl text-[#252A27] dark:text-[#F4F1EA]">
          {footer}
        </div>
      )}
    </div>
  );
}
