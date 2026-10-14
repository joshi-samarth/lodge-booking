export default function Badge({ status, variant, children, className = '' }) {
  const activeKey = (variant || status || '').toUpperCase();

  let colorStyle = 'bg-[#F0EBE4] dark:bg-[#243640] text-[#38444B] dark:text-[#CDD5D8] border-[#DCD7CF] dark:border-[#40515A]';
  let dotColor = 'bg-[#C7B6A0]';
  let label = children || status;

  if (activeKey === 'ACTIVE' || activeKey === 'SUCCESS' || activeKey === 'FOREST' || activeKey === 'CONFIRMED' || activeKey === 'CHECKED_IN') {
    colorStyle = 'bg-[#1EAA64]/10 dark:bg-[#1EAA64]/20 text-[#166534] dark:text-[#4ade80] border-[#1EAA64]/30 dark:border-[#1EAA64]/40 font-semibold';
    dotColor = 'bg-[#1EAA64]';
    label = label || 'Active';
  } else if (activeKey === 'MAINTENANCE' || activeKey === 'WARNING' || activeKey === 'PENDING') {
    colorStyle = 'bg-[#F59E0B]/10 dark:bg-[#F59E0B]/20 text-[#b45309] dark:text-[#fbbf24] border-[#F59E0B]/30 dark:border-[#F59E0B]/40 font-semibold';
    dotColor = 'bg-[#F59E0B]';
    label = label || 'Warning';
  } else if (activeKey === 'DANGER' || activeKey === 'ERROR' || activeKey === 'CANCELLED' || activeKey === 'NO_SHOW') {
    colorStyle = 'bg-[#DC2626]/10 dark:bg-[#DC2626]/20 text-[#b91c1c] dark:text-[#f87171] border-[#DC2626]/30 dark:border-[#DC2626]/40 font-semibold';
    dotColor = 'bg-[#DC2626]';
    label = label || 'Error';
  } else if (activeKey === 'GOLD' || activeKey === 'COPPER' || activeKey === 'ACCENT' || activeKey === 'FEATURED') {
    colorStyle = 'bg-[#B77952]/10 dark:bg-[#B77952]/20 text-[#B77952] dark:text-[#D79B72] border-[#B77952]/30 dark:border-[#D79B72]/40 font-semibold';
    dotColor = 'bg-[#B77952] dark:bg-[#D79B72]';
    label = label || 'Featured';
  } else if (activeKey === 'PRIMARY' || activeKey === 'NAVY') {
    colorStyle = 'bg-[#1F3442]/10 dark:bg-[#F7F5F0]/10 text-[#1F3442] dark:text-[#F7F5F0] border-[#1F3442]/20 dark:border-[#40515A] font-semibold';
    dotColor = 'bg-[#1F3442] dark:bg-[#F7F5F0]';
    label = label || 'Primary';
  } else if (activeKey === 'INFO' || activeKey === 'BLUE' || activeKey === 'COMPLETED' || activeKey === 'CHECKED_OUT') {
    colorStyle = 'bg-[#3B82F6]/10 dark:bg-[#3B82F6]/20 text-[#1d4ed8] dark:text-[#60a5fa] border-[#3B82F6]/30 dark:border-[#3B82F6]/40 font-semibold';
    dotColor = 'bg-[#3B82F6]';
    label = label || 'Info';
  }

  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium border ${colorStyle} ${className}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full mr-1.5 shrink-0 ${dotColor}`} />
      {label}
    </span>
  );
}
