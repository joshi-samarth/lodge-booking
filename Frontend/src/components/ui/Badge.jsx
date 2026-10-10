export default function Badge({ status, variant, children, className = '' }) {
  const activeKey = (variant || status || '').toUpperCase();
  
  let colorStyle = 'bg-slate-100 text-slate-700 border-slate-200/80';
  let dotColor = 'bg-slate-400';
  let label = children || status;

  if (activeKey === 'ACTIVE' || activeKey === 'SUCCESS') {
    colorStyle = 'bg-emerald-50 text-emerald-800 border-emerald-200/80';
    dotColor = 'bg-emerald-500';
    label = label || 'Active';
  } else if (activeKey === 'MAINTENANCE' || activeKey === 'WARNING') {
    colorStyle = 'bg-amber-50 text-amber-800 border-amber-200/80';
    dotColor = 'bg-amber-500';
    label = label || 'Maintenance';
  } else if (activeKey === 'INACTIVE' || activeKey === 'NEUTRAL') {
    colorStyle = 'bg-slate-100 text-slate-600 border-slate-200/80';
    dotColor = 'bg-slate-400';
    label = label || 'Inactive';
  } else if (activeKey === 'DANGER' || activeKey === 'ERROR') {
    colorStyle = 'bg-rose-50 text-rose-800 border-rose-200/80';
    dotColor = 'bg-rose-500';
    label = label || 'Error';
  } else if (activeKey === 'GOLD' || activeKey === 'FEATURED') {
    colorStyle = 'bg-[#EDE6DB] text-[#B78A50] border-[#B78A50]/30 font-semibold';
    dotColor = 'bg-[#B78A50]';
    label = label || 'Featured';
  } else if (activeKey === 'FOREST' || activeKey === 'PRIMARY') {
    colorStyle = 'bg-[#23473D]/10 text-[#23473D] border-[#23473D]/20 font-semibold';
    dotColor = 'bg-[#23473D]';
    label = label || 'Lodge';
  } else if (activeKey === 'INFO' || activeKey === 'BLUE') {
    colorStyle = 'bg-indigo-50 text-indigo-800 border-indigo-200/80 font-semibold';
    dotColor = 'bg-indigo-500';
    label = label || 'Info';
  }

  return (
    <span
      className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold border ${colorStyle} ${className}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full mr-1.5 shrink-0 ${dotColor}`} />
      {label}
    </span>
  );
}
