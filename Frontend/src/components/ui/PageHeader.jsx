export default function PageHeader({
  title,
  subtitle,
  action,
  breadcrumbs,
  className = '',
}) {
  return (
    <div className={`flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-[#EDE6DB] pb-5 mb-6 ${className}`}>
      <div className="space-y-1">
        {breadcrumbs && (
          <div className="flex items-center gap-2 text-xs font-semibold text-[#B78A50] mb-1">
            {breadcrumbs}
          </div>
        )}
        <h1 className="text-2xl sm:text-3xl font-extrabold text-[#252A27] tracking-tight font-editorial">
          {title}
        </h1>
        {subtitle && (
          <p className="text-xs sm:text-sm text-[#717A74] max-w-2xl leading-relaxed">
            {subtitle}
          </p>
        )}
      </div>
      {action && <div className="sm:self-start shrink-0">{action}</div>}
    </div>
  );
}
