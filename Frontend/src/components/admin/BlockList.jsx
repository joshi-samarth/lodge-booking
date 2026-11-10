import { Pencil, Trash2 } from 'lucide-react';
import { getTodayDateString } from '../../utils/dateValidation.js';
import { getBlockStatus } from '../../utils/maintenanceStatus.js';

function toDay(value) {
  return new Date(value).toISOString().split('T')[0];
}

function prettyDate(day) {
  return new Date(`${day}T00:00:00.000Z`).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

const TONES = {
  neutral: 'border-[#DCD7CF] bg-[#F0EBE4] text-[#38444B] dark:border-[#40515A] dark:bg-[#243640] dark:text-[#CDD5D8]',
  warning: 'border-[#F59E0B]/40 bg-[#F59E0B]/10 text-[#b45309] dark:text-[#fbbf24]',
  info: 'border-[#3B82F6]/30 bg-[#3B82F6]/10 text-[#1d4ed8] dark:text-[#60a5fa]',
};

function StatusPill({ block }) {
  const status = getBlockStatus(block, getTodayDateString());
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${TONES[status.tone]}`}>
      {status.label}
    </span>
  );
}

const actionBtn =
  'inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg border border-[#DCD7CF] px-3 text-sm font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B77952] dark:border-[#40515A]';

/**
 * Maintenance windows for a room: a table on larger screens, stacked cards on phones.
 * `roomLabel` (optional) maps a block to the room it applies to.
 */
export default function BlockList({ blocks, onEdit, onDelete, roomLabel }) {
  return (
    <>
      <div className="hidden overflow-hidden rounded-xl border border-[#DCD7CF] bg-white dark:border-[#40515A] dark:bg-[#1B2A32] md:block">
        <table className="w-full border-collapse text-left">
          <caption className="sr-only">Maintenance windows</caption>
          <thead>
            <tr className="bg-[#F0EBE4] text-xs font-semibold uppercase tracking-wider text-[#38444B] dark:bg-[#243640] dark:text-[#CDD5D8]">
              {roomLabel && <th scope="col" className="px-4 py-3">Room</th>}
              <th scope="col" className="px-4 py-3">From</th>
              <th scope="col" className="px-4 py-3">Until (check-out)</th>
              <th scope="col" className="px-4 py-3">Reason</th>
              <th scope="col" className="px-4 py-3">Status</th>
              <th scope="col" className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#DCD7CF] text-sm text-[#1F3442] dark:divide-[#40515A] dark:text-[#F7F5F0]">
            {blocks.map((block) => (
              <tr key={block.id} className="hover:bg-[#FAF8F4] dark:hover:bg-[#243640]/50">
                {roomLabel && <td className="px-4 py-3 font-semibold">{roomLabel(block)}</td>}
                <td className="px-4 py-3 font-semibold">{prettyDate(toDay(block.startDate))}</td>
                <td className="px-4 py-3 font-semibold">{prettyDate(toDay(block.endDate))}</td>
                <td className="px-4 py-3">
                  {block.reason || <span className="italic text-[#38444B] dark:text-[#CDD5D8]">No reason given</span>}
                </td>
                <td className="px-4 py-3">
                  <StatusPill block={block} />
                </td>
                <td className="px-4 py-3">
                  <div className="flex justify-end gap-1.5">
                    <button type="button" onClick={() => onEdit(block)} className={`${actionBtn} text-[#1F3442] hover:bg-[#F0EBE4] dark:text-[#F7F5F0] dark:hover:bg-[#243640]`}>
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" /> Edit
                    </button>
                    <button type="button" onClick={() => onDelete(block)} className={`${actionBtn} text-rose-700 hover:bg-rose-50 dark:text-rose-300 dark:hover:bg-rose-950/30`}>
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Delete
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="space-y-3 md:hidden">
        {blocks.map((block) => (
          <li key={block.id} className="space-y-3 rounded-xl border border-[#DCD7CF] bg-white p-4 dark:border-[#40515A] dark:bg-[#1B2A32]">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                {roomLabel && <p className="text-xs font-semibold uppercase tracking-wider text-[#B77952] dark:text-[#D79B72]">{roomLabel(block)}</p>}
                <p className="text-base font-bold text-[#1F3442] dark:text-[#F7F5F0]">
                  {prettyDate(toDay(block.startDate))} to {prettyDate(toDay(block.endDate))}
                </p>
              </div>
              <StatusPill block={block} />
            </div>
            <p className="text-sm text-[#38444B] dark:text-[#CDD5D8]">
              {block.reason || <span className="italic">No reason given</span>}
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => onEdit(block)} className={`${actionBtn} justify-center text-[#1F3442] hover:bg-[#F0EBE4] dark:text-[#F7F5F0] dark:hover:bg-[#243640]`}>
                <Pencil className="h-4 w-4" aria-hidden="true" /> Edit
              </button>
              <button type="button" onClick={() => onDelete(block)} className={`${actionBtn} justify-center text-rose-700 hover:bg-rose-50 dark:text-rose-300 dark:hover:bg-rose-950/30`}>
                <Trash2 className="h-4 w-4" aria-hidden="true" /> Delete
              </button>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
