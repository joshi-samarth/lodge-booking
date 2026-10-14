export default function Badge({ status, variant, children, className = '' }) {
  const activeKey = (variant || status || '').toUpperCase();
  
  let colorStyle = 'bg-slate-100 text-slate-700 border-slate-200/80';
  let dotColor = 'bg-slate-400';
  let label = children || status;

  if (activeKey === 'ACTIVE' || activeKey === 'SUCCESS') {
    colorStyle = 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-800/60';
    dotColor = 'bg-emerald-500';
    label = label || 'Active';
  } else if (activeKey === 'MAINTENANCE' || activeKey === 'WARNING') {
    colorStyle = 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-200/80 dark:border-amber-800/60';
    dotColor = 'bg-amber-500';
    label = label || 'Maintenance';
  } else if (activeKey === 'INACTIVE' || activeKey === 'NEUTRAL') {
    colorStyle = 'bg-slate-100 dark:bg-[#151D1A] text-slate-600 dark:text-[#B8C4BB] border-slate-200/80 dark:border-[#394940]';
    dotColor = 'bg-slate-400';
    label = label || 'Inactive';
  } else if (activeKey === 'DANGER' || activeKey === 'ERROR') {
    colorStyle = 'bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-300 border-rose-200/80 dark:border-rose-800/60';
    dotColor = 'bg-rose-500';
    label = label || 'Error';
  } else if (activeKey === 'GOLD' || activeKey === 'FEATURED') {
    colorStyle = 'bg-[#EDE6DB] dark:bg-[#29362F] text-[#B78A50] dark:text-[#D4AC73] border-[#B78A50]/30 dark:border-[#D4AC73]/40 font-semibold';
    dotColor = 'bg-[#B78A50] dark:bg-[#D4AC73]';
    label = label || 'Featured';
  } else if (activeKey === 'FOREST' || activeKey === 'PRIMARY') {
    colorStyle = 'bg-[#23473D]/10 dark:bg-[#6EAA8D]/15 text-[#23473D] dark:text-[#6EAA8D] border-[#23473D]/20 dark:border-[#6EAA8D]/30 font-semibold';
    dotColor = 'bg-[#23473D] dark:bg-[#6EAA8D]';
    label = label || 'Lodge';
  } else if (activeKey === 'INFO' || activeKey === 'BLUE') {
    colorStyle = 'bg-indigo-50 dark:bg-indigo-950/40 text-indigo-800 dark:text-indigo-300 border-indigo-200/80 dark:border-indigo-800/60 font-semibold';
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
