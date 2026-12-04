import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';

import { darkColors, lightColors, type Colors } from './tokens';

export type Appearance = 'system' | 'light' | 'dark';

type ThemeState = { colors: Colors; appearance: Appearance; setAppearance: (a: Appearance) => void };

const ThemeContext = createContext<ThemeState>({ colors: lightColors, appearance: 'system', setAppearance: () => {} });
const key = 'palo.appearance';

/** "Seguir o sistema" é o default e muda logo com o sistema, sem reiniciar. */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const [appearance, setAppearanceState] = useState<Appearance>('system');

  useEffect(() => {
    AsyncStorage.getItem(key).then((v) => {
      if (v === 'light' || v === 'dark' || v === 'system') setAppearanceState(v);
    });
  }, []);

  const value = useMemo<ThemeState>(() => {
    const dark = appearance === 'system' ? system === 'dark' : appearance === 'dark';
    return {
      colors: dark ? darkColors : lightColors,
      appearance,
      setAppearance: (a) => {
        setAppearanceState(a);
        AsyncStorage.setItem(key, a).catch(() => {});
      },
    };
  }, [appearance, system]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export const useTheme = () => useContext(ThemeContext);
export const useColors = () => useContext(ThemeContext).colors;
