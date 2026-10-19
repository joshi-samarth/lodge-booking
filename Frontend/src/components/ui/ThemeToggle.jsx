import { Sun, Moon } from 'lucide-react';
import { useTheme } from '../../hooks/useTheme.js';

export default function ThemeToggle({ className = '' }) {
  const { resolvedTheme, setTheme } = useTheme();
  const isDark = resolvedTheme === 'dark';

  const toggleTheme = () => {
    setTheme(isDark ? 'light' : 'dark');
  };

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      className={`relative inline-flex items-center justify-center w-8.5 h-8.5 sm:w-9 sm:h-9 rounded-lg bg-white dark:bg-[#101A20] border border-[#DCD7CF] dark:border-[#40515A] text-[#1F3442] dark:text-[#F7F5F0] hover:bg-[#F0EBE4] dark:hover:bg-[#1B2A32] hover:border-[#B77952] dark:hover:border-[#B77952] transition-colors cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#B77952]/40 shadow-xs ${className}`}
    >
      {isDark ? (
        <Sun className="w-4 h-4 text-[#D79B72] transition-transform duration-200 hover:rotate-45" aria-hidden="true" />
      ) : (
        <Moon className="w-4 h-4 text-[#1F3442] transition-transform duration-200 hover:-rotate-12" aria-hidden="true" />
      )}
    </button>
  );
}

