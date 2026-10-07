export default function Badge({ status, className = '' }) {
  let colorStyle = 'bg-slate-100 text-slate-700 border-slate-200';
  let label = status;

  if (status === 'ACTIVE') {
    colorStyle = 'bg-emerald-50 text-emerald-700 border-emerald-200';
    label = 'Active';
  } else if (status === 'MAINTENANCE') {
    colorStyle = 'bg-amber-50 text-amber-700 border-amber-200';
    label = 'Maintenance';
  } else if (status === 'INACTIVE') {
    colorStyle = 'bg-slate-100 text-slate-600 border-slate-200';
    label = 'Inactive';
  }

  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${colorStyle} ${className}`}
    >
      <span
        className={`w-1.5 h-1.5 rounded-full mr-1.5 ${
          status === 'ACTIVE'
            ? 'bg-emerald-500'
            : status === 'MAINTENANCE'
            ? 'bg-amber-500'
            : 'bg-slate-400'
        }`}
      />
      {label}
    </span>
  );
}
