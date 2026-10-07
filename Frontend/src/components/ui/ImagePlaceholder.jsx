export default function ImagePlaceholder({
  text = 'Photo Coming Soon',
  aspect = 'aspect-4/3',
  className = '',
}) {
  return (
    <div
      className={`${aspect} w-full bg-[#EDE6DB]/40 border border-[#EDE6DB] rounded-2xl flex flex-col items-center justify-center p-4 text-[#717A74] select-none ${className}`}
    >
      <svg
        className="w-10 h-10 text-[#B78A50]/60 mb-2"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={1.5}
          d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
        />
      </svg>
      <span className="text-xs font-semibold text-[#717A74] text-center">{text}</span>
    </div>
  );
}
