import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

export type Theme = 'light' | 'dark';

const STORAGE_KEY = 'vk-theme';
const META_COLORS: Record<Theme, string> = { light: '#f5f5f3', dark: '#0a0a0a' };

interface ThemeContextValue {
  theme: Theme;
  /** True once the user has picked a mode; until then we follow the OS setting. */
  isExplicit: boolean;
  setTheme: (theme: Theme) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

const systemTheme = (): Theme =>
  window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';

const storedTheme = (): Theme | null => {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    return value === 'light' || value === 'dark' ? value : null;
  } catch {
    return null;
  }
};

const applyTheme = (theme: Theme, animate: boolean) => {
  const root = document.documentElement;
  if (animate) {
    root.classList.add('theme-transition');
    window.setTimeout(() => root.classList.remove('theme-transition'), 350);
  }
  root.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', META_COLORS[theme]);
};

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [explicit, setExplicit] = useState<Theme | null>(storedTheme);
  const [system, setSystem] = useState<Theme>(systemTheme);
  const theme = explicit ?? system;

  // Follow OS changes while the user hasn't chosen a mode.
  useEffect(() => {
    const query = window.matchMedia?.('(prefers-color-scheme: dark)');
    if (!query) return;
    const onChange = () => setSystem(query.matches ? 'dark' : 'light');
    query.addEventListener?.('change', onChange);
    return () => query.removeEventListener?.('change', onChange);
  }, []);

  const [hasMounted, setHasMounted] = useState(false);
  useEffect(() => {
    applyTheme(theme, hasMounted);
    setHasMounted(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [theme]);

  const setTheme = useCallback((next: Theme) => {
    setExplicit(next);
    try { localStorage.setItem(STORAGE_KEY, next); } catch { /* storage unavailable */ }
  }, []);

  // Lets code outside React (the assistant) switch the theme.
  useEffect(() => {
    const onSet = (event: Event) => {
      const next = (event as CustomEvent).detail;
      if (next === 'light' || next === 'dark') setTheme(next);
    };
    window.addEventListener('vk:set-theme', onSet);
    return () => window.removeEventListener('vk:set-theme', onSet);
  }, [setTheme]);

  const value = useMemo<ThemeContextValue>(() => ({
    theme,
    isExplicit: explicit !== null,
    setTheme,
    toggleTheme: () => setTheme(theme === 'dark' ? 'light' : 'dark'),
  }), [theme, explicit, setTheme]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
};

export const useTheme = (): ThemeContextValue => {
  const context = useContext(ThemeContext);
  if (!context) throw new Error('useTheme must be used inside <ThemeProvider>');
  return context;
};
