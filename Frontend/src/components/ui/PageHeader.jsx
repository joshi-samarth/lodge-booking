export default function PageHeader({
  title,
  subtitle,
  action,
  breadcrumbs,
  className = '',
}) {
  return (
    <div className={`flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-[#DCD7CF] dark:border-[#40515A] pb-5 mb-6 ${className}`}>
      <div className="space-y-1">
        {breadcrumbs && (
          <div className="flex items-center gap-2 text-xs font-semibold text-[#B77952] dark:text-[#D79B72] mb-1">
            {breadcrumbs}
          </div>
        )}
        <h1 className="text-2xl sm:text-3xl font-bold text-[#1F3442] dark:text-[#F7F5F0] tracking-tight">
          {title}
        </h1>
        {subtitle && (
          <p className="text-xs sm:text-sm text-[#38444B] dark:text-[#CDD5D8] max-w-2xl leading-relaxed">
            {subtitle}
          </p>
        )}
      </div>
      {action && <div className="sm:self-start shrink-0">{action}</div>}
    </div>
  );
}
