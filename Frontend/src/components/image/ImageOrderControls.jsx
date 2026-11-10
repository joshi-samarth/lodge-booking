import { ChevronLeft, ChevronRight } from 'lucide-react';

const btn =
  'inline-flex h-10 w-10 items-center justify-center rounded-lg text-white transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-white';

export default function ImageOrderControls({ index, totalImages, onMoveLeft, onMoveRight, disabled = false }) {
  const isFirst = index === 0;
  const isLast = index === totalImages - 1;

  return (
    <div className="flex items-center gap-0.5 rounded-xl bg-navy-dark/85 p-0.5 backdrop-blur-xs">
      <button
        type="button"
        onClick={onMoveLeft}
        disabled={disabled || isFirst}
        className={`${btn} ${disabled || isFirst ? 'cursor-not-allowed opacity-30' : 'cursor-pointer hover:bg-white/15'}`}
        aria-label={`Move photo ${index + 1} earlier`}
      >
        <ChevronLeft className="h-4 w-4" aria-hidden="true" />
      </button>
      <span className="px-1 text-[11px] font-semibold tabular-nums text-white" aria-hidden="true">
        {index + 1}/{totalImages}
      </span>
      <button
        type="button"
        onClick={onMoveRight}
        disabled={disabled || isLast}
        className={`${btn} ${disabled || isLast ? 'cursor-not-allowed opacity-30' : 'cursor-pointer hover:bg-white/15'}`}
        aria-label={`Move photo ${index + 1} later`}
      >
        <ChevronRight className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}
