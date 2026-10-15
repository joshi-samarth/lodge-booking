import { useRef } from 'react';
import { IndianRupee, CalendarCheck, BedDouble, XCircle, RotateCcw } from 'lucide-react';

const TABS = [
  { id: 'revenue', label: 'Revenue', icon: IndianRupee, description: 'Captured payments & net cash flow' },
  { id: 'bookings', label: 'Bookings', icon: CalendarCheck, description: 'Reservations & state transitions' },
  { id: 'room-performance', label: 'Room Performance', icon: BedDouble, description: 'Occupancy & room inventory' },
  { id: 'cancellations', label: 'Cancellations', icon: XCircle, description: 'Cancellation rates & reasons' },
  { id: 'refunds', label: 'Refunds', icon: RotateCcw, description: 'Refund completions & statuses' },
];

export default function ReportTabs({ activeTab, onTabChange }) {
  const tabRefs = useRef([]);

  const handleKeyDown = (e, index) => {
    let newIndex;
    if (e.key === 'ArrowRight') {
      newIndex = (index + 1) % TABS.length;
    } else if (e.key === 'ArrowLeft') {
      newIndex = (index - 1 + TABS.length) % TABS.length;
    } else if (e.key === 'Home') {
      newIndex = 0;
    } else if (e.key === 'End') {
      newIndex = TABS.length - 1;
    } else {
      return;
    }

    e.preventDefault();
    onTabChange(TABS[newIndex].id);
    if (tabRefs.current[newIndex]) {
      tabRefs.current[newIndex].focus();
    }
  };

  return (
    <div className="border-b border-[#DCD7CF] dark:border-[#40515A] bg-white dark:bg-[#1B2A32] rounded-t-xl px-4 pt-3 pb-0 shadow-xs">
      <nav
        role="tablist"
        aria-label="Report Categories"
        className="flex space-x-2 sm:space-x-4 overflow-x-auto no-scrollbar"
      >
        {TABS.map((tab, idx) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;

          return (
            <button
              key={tab.id}
              ref={(el) => { tabRefs.current[idx] = el; }}
              role="tab"
              id={`report-tab-${tab.id}`}
              aria-selected={isActive}
              aria-controls={`report-panel-${tab.id}`}
              tabIndex={isActive ? 0 : -1}
              onClick={() => onTabChange(tab.id)}
              onKeyDown={(e) => handleKeyDown(e, idx)}
              className={`group flex items-center gap-2 py-3 px-3.5 text-xs sm:text-sm font-medium border-b-2 transition-all whitespace-nowrap focus:outline-none rounded-t-md cursor-pointer ${
                isActive
                  ? 'border-[#B77952] text-[#1F3442] dark:text-[#F7F5F0] bg-[#FAF8F4] dark:bg-[#101A20] font-bold'
                  : 'border-transparent text-[#38444B] dark:text-[#CDD5D8] hover:text-[#1F3442] dark:hover:text-[#F7F5F0] hover:bg-[#F0EBE4]/50 dark:hover:bg-[#243640]/50'
              }`}
            >
              <Icon
                className={`w-4 h-4 transition-colors ${
                  isActive ? 'text-[#B77952]' : 'text-[#38444B] dark:text-[#CDD5D8] group-hover:text-[#1F3442] dark:group-hover:text-[#F7F5F0]'
                }`}
                aria-hidden="true"
              />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
