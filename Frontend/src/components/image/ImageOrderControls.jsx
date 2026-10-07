export default function ImageOrderControls({
  index,
  totalImages,
  onMoveLeft,
  onMoveRight,
  disabled = false,
}) {
  const isFirst = index === 0;
  const isLast = index === totalImages - 1;

  return (
    <div className="flex items-center gap-1 bg-slate-900/80 backdrop-blur-xs p-1 rounded-xl shadow-md border border-slate-700/50">
      <button
        type="button"
        onClick={onMoveLeft}
        disabled={disabled || isFirst}
        className={`p-1.5 rounded-lg text-white transition-all ${
          disabled || isFirst
            ? 'opacity-30 cursor-not-allowed'
            : 'hover:bg-slate-700 hover:text-purple-300 active:scale-95'
        }`}
        title="Move Left"
        aria-label="Move image left"
      >
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M15 19l-7-7 7-7" />
        </svg>
      </button>

      <span className="text-[10px] font-mono text-slate-300 px-1 font-semibold">
        {index + 1}/{totalImages}
      </span>

      <button
        type="button"
        onClick={onMoveRight}
        disabled={disabled || isLast}
        className={`p-1.5 rounded-lg text-white transition-all ${
          disabled || isLast
            ? 'opacity-30 cursor-not-allowed'
            : 'hover:bg-slate-700 hover:text-purple-300 active:scale-95'
        }`}
        title="Move Right"
        aria-label="Move image right"
      >
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M9 5l7 7-7 7" />
        </svg>
      </button>
    </div>
  );
}
