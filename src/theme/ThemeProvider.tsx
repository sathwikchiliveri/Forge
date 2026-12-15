import { createContext, useCallback, useContext, useEffect, useMemo, useState, type PropsWithChildren } from 'react';
import { useColorScheme } from 'react-native';
import { useSQLiteContext } from 'expo-sqlite';
import { colors, lightColors, type ForgePalette } from '@/src/theme';

export type ColorScheme = 'system' | 'light' | 'dark';
type ThemeContextValue = { mode: ColorScheme; palette: ForgePalette; setMode: (mode: ColorScheme) => Promise<void> };
const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: PropsWithChildren) {
  const db = useSQLiteContext();
  const systemScheme = useColorScheme();
  const [mode, setModeState] = useState<ColorScheme>('system');
  useEffect(() => {
    let active = true;
    void db.getFirstAsync<{ color_scheme: ColorScheme }>("SELECT color_scheme FROM app_preferences WHERE profile_id = 'local-profile'")
      .then((row) => { if (active && row) setModeState(row.color_scheme); })
      .catch((cause: unknown) => { console.error('Could not load display preference.', cause); });
    return () => { active = false; };
  }, [db]);
  const setMode = useCallback(async (next: ColorScheme) => {
    try {
      await db.runAsync("INSERT INTO app_preferences (profile_id, color_scheme) VALUES ('local-profile', ?) ON CONFLICT(profile_id) DO UPDATE SET color_scheme = excluded.color_scheme, updated_at = CURRENT_TIMESTAMP", next);
      setModeState(next);
    } catch (error) { throw new Error('Could not save appearance preference.', { cause: error }); }
  }, [db]);
  const resolved = mode === 'system' ? (systemScheme === 'dark' ? 'dark' : 'light') : mode;
  const value = useMemo(() => ({ mode, palette: resolved === 'dark' ? colors : lightColors, setMode }), [mode, resolved, setMode]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useForgeTheme(): ThemeContextValue {
  const value = useContext(ThemeContext);
  if (!value) throw new Error('useForgeTheme must be used inside ThemeProvider.');
  return value;
}
