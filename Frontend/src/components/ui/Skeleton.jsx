export default function Skeleton({
  variant = 'text', // text, rect, circle, card
  count = 1,
  className = '',
}) {
  const base = 'animate-pulse bg-[#EDE6DB]/70 rounded-xl';

  const variants = {
    text: 'h-4 w-full my-1',
    rect: 'h-32 w-full',
    circle: 'h-12 w-12 rounded-full',
    card: 'h-64 w-full border border-[#EDE6DB] bg-white p-6 space-y-4',
  };

  const skeletonClass = `${base} ${variants[variant] || variants.text} ${className}`;

  if (count > 1) {
    return (
      <div className="space-y-3 w-full">
        {Array.from({ length: count }).map((_, i) => (
          <div key={i} className={skeletonClass} />
        ))}
      </div>
    );
  }

  return <div className={skeletonClass} />;
}
