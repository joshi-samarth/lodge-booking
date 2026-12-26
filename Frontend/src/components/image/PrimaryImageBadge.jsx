import { Star } from 'lucide-react';

export default function PrimaryImageBadge({ className = '' }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full bg-accent px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-accent-foreground ${className}`}
    >
      <Star className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
      Cover photo
    </span>
  );
}
