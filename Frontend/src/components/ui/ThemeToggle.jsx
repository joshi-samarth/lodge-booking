import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../../hooks/useTheme.js';

export default function ThemeToggle({ onNavy = false }) {
  const { resolvedTheme, setTheme } = useTheme();
  const night = resolvedTheme === 'dark';
  const Icon = night ? Sun : Moon;
  const label = night ? 'Switch to light mode' : 'Switch to night mode';
  const colors = onNavy
    ? 'text-ivory hover:bg-white/10 focus-visible:ring-copper-light'
    : 'text-foreground hover:bg-surface-secondary focus-visible:ring-accent';

  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={() => setTheme(night ? 'light' : 'dark')}
      className={`inline-flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors focus-visible:ring-2 ${colors}`}
    >
      <Icon aria-hidden="true" className="size-5" />
    </button>
  );
}
