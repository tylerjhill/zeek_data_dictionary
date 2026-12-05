import { useEffect, useState } from 'react';

export type ThemeName = 'dark' | 'light';

function initialTheme(): ThemeName {
  if (typeof document === 'undefined') return 'dark';
  return document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
}

export function useTheme() {
  const [theme, setTheme] = useState<ThemeName>(initialTheme);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem('zeek-dictionary-theme', theme);
    } catch {
      /* private mode */
    }
  }, [theme]);

  return {
    theme,
    toggle: () => setTheme(current => (current === 'dark' ? 'light' : 'dark')),
  };
}
