export default function Skeleton({
  variant = 'text', // text, rect, circle, card
  count = 1,
  className = '',
}) {
  const base = 'animate-pulse motion-reduce:animate-none bg-surface-secondary rounded-xl';

  const variants = {
    text: 'h-4 w-full my-1',
    rect: 'h-32 w-full',
    circle: 'h-12 w-12 rounded-full',
    card: 'h-72 w-full border border-border',
  };

  const skeletonClass = `${base} ${variants[variant] || variants.text} ${className}`;

  if (count > 1 && variant === 'card') {
    // Cards sit inside the caller's grid, so render siblings directly
    return Array.from({ length: count }).map((_, i) => <div key={i} className={skeletonClass} aria-hidden="true" />);
  }

  if (count > 1) {
    return (
      <div className="space-y-3 w-full" aria-hidden="true">
        {Array.from({ length: count }).map((_, i) => (
          <div key={i} className={skeletonClass} />
        ))}
      </div>
    );
  }

  return <div className={skeletonClass} aria-hidden="true" />;
}
