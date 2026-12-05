import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useColorScheme, useWindowDimensions } from 'react-native';

import { darkColors, layout, lightColors, typeScale, type Colors, type TypeScale } from './tokens';

export type Appearance = 'system' | 'light' | 'dark';

type ThemeState = {
  colors: Colors;
  /** A escala de letra: a densa nos ecrãs largos, a do polegar no telemóvel. */
  type: TypeScale;
  /** Se a janela é larga (sidebar e barra de topo). Lido do contexto, não das dimensões. */
  dense: boolean;
  appearance: Appearance;
  setAppearance: (a: Appearance) => void;
};

const ThemeContext = createContext<ThemeState>({ colors: lightColors, type: typeScale.phone, dense: false, appearance: 'system', setAppearance: () => {} });
const key = 'palo.appearance';

/** "Seguir o sistema" é o default e muda logo com o sistema, sem reiniciar. */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  // Só muda quando a janela atravessa o limite: o texto não se redesenha a
  // cada pixel de um redimensionar.
  const wide = useWindowDimensions().width >= layout.wideBreakpoint;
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
      type: wide ? typeScale.wide : typeScale.phone,
      dense: wide,
      appearance,
      setAppearance: (a) => {
        setAppearanceState(a);
        AsyncStorage.setItem(key, a).catch(() => {});
      },
    };
  }, [appearance, system, wide]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export const useTheme = () => useContext(ThemeContext);
export const useColors = () => useContext(ThemeContext).colors;
export const useType = () => useContext(ThemeContext).type;
/** Ecrã largo, sem cada componente ficar a ouvir o tamanho da janela. */
export const useDense = () => useContext(ThemeContext).dense;
