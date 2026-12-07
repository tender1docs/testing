import { useCallback, useEffect, useState, createContext, useContext } from 'react';

// ---- Theme ----
type Theme = 'light' | 'dark';
const THEME_KEY = 'wd-theme';

/** What the theme is right now: the user's saved choice, or the OS preference until they make one. */
function readTheme(): Theme {
  if (typeof window === 'undefined') return 'light';
  const stored = localStorage.getItem(THEME_KEY);
  if (stored === 'light' || stored === 'dark') return stored;
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

/** Applies the theme to the document before the app renders (called from main.tsx). */
export function applyStoredTheme() {
  document.documentElement.classList.toggle('dark', readTheme() === 'dark');
}

export function useTheme() {
  const [theme, setThemeState] = useState<Theme>(readTheme);
  const setTheme = useCallback((next: Theme) => {
    setThemeState(next);
    document.documentElement.classList.toggle('dark', next === 'dark');
    localStorage.setItem(THEME_KEY, next);
  }, []);
  const toggle = useCallback(() => setTheme(readTheme() === 'light' ? 'dark' : 'light'), [setTheme]);
  return { theme, setTheme, toggle };
}

export function useMediaQuery(query: string) {
  const [matches, setMatches] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia(query).matches : false,
  );
  useEffect(() => {
    const m = window.matchMedia(query);
    const fn = () => setMatches(m.matches);
    fn();
    m.addEventListener('change', fn);
    return () => m.removeEventListener('change', fn);
  }, [query]);
  return matches;
}

// ---- Toast ----
export interface Toast { id: number; title: string; tone?: 'default' | 'success' | 'danger' }
interface ToastCtx { toasts: Toast[]; push: (t: Omit<Toast, 'id'>) => void; dismiss: (id: number) => void }
export const ToastContext = createContext<ToastCtx | null>(null);
export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx;
}
