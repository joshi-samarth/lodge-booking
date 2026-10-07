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
      className={`bg-white rounded-2xl border border-[#EDE6DB] shadow-xs ${
        hoverable ? 'hover:shadow-lg hover:border-[#B78A50]/50 transition-all duration-300' : ''
      } ${className}`}
      {...props}
    >
      {header && (
        <div className="px-6 py-4 border-b border-[#EDE6DB]/60 font-semibold text-[#252A27]">
          {header}
        </div>
      )}
      <div className="p-6">{children}</div>
      {footer && (
        <div className="px-6 py-4 border-t border-[#EDE6DB]/60 bg-[#FAF8F4]/50 rounded-b-2xl">
          {footer}
        </div>
      )}
    </div>
  );
}
