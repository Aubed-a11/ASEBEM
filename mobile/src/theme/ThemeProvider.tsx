import React, { createContext, useContext, useMemo } from 'react';
import { useSession } from '../state/session';
import { dark, light, type Palette } from './tokens';

const ThemeContext = createContext<{ p: Palette; mode: 'dark' | 'light' }>({ p: dark, mode: 'dark' });

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const mode = useSession((s) => s.theme);
  const value = useMemo(() => ({ p: mode === 'light' ? light : dark, mode }), [mode]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export const useTheme = () => useContext(ThemeContext);
