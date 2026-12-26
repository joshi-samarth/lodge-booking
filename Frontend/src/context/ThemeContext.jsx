import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useState } from 'react';

const ThemeContext = createContext(null);
const key = 'lodge_theme';
const systemTheme = window.matchMedia('(prefers-color-scheme: dark)');

function getTheme() {
  try {
    const saved = localStorage.getItem(key);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    // A manual choice still works in memory when storage is blocked.
  }
  return 'system';
}

export function ThemeProvider({ children }) {
  const [preference, setPreference] = useState(getTheme);
  const [systemDark, setSystemDark] = useState(() => systemTheme.matches);
  const resolvedTheme = preference === 'system' ? (systemDark ? 'dark' : 'light') : preference;

  useLayoutEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', resolvedTheme === 'dark');
    root.dataset.theme = resolvedTheme;
    root.style.colorScheme = resolvedTheme;
  }, [resolvedTheme]);

  useEffect(() => {
    const onSystemChange = event => setSystemDark(event.matches);
    const onStorage = event => {
      if (event.key === key || event.key === null) setPreference(getTheme());
    };
    systemTheme.addEventListener('change', onSystemChange);
    window.addEventListener('storage', onStorage);
    return () => {
      systemTheme.removeEventListener('change', onSystemChange);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const value = useMemo(() => ({
    theme: preference,
    resolvedTheme,
    setTheme(next) {
      setPreference(next);
      try {
        if (next === 'system') localStorage.removeItem(key);
        else localStorage.setItem(key, next);
      } catch {
        // Retain this tab's selection for the current visit.
      }
    },
  }), [preference, resolvedTheme]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useTheme() {
  return useContext(ThemeContext);
}
