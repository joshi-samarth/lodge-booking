import { createContext, useContext, useEffect, useMemo } from 'react';

// The site is light-mode only. The context is kept so existing useTheme() callers keep working.
const THEME_VALUE = { theme: 'light', resolvedTheme: 'light', setTheme: () => {} };

const ThemeContext = createContext(THEME_VALUE);

export function ThemeProvider({ children }) {
  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove('dark');
    root.setAttribute('data-theme', 'light');
    root.style.colorScheme = 'light';
    try {
      localStorage.removeItem('lodge_theme');
    } catch {
      // Ignore localStorage access failures
    }
  }, []);

  const value = useMemo(() => THEME_VALUE, []);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useTheme() {
  return useContext(ThemeContext);
}
