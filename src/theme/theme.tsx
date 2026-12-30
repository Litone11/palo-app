import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Platform, useColorScheme } from 'react-native';

import { darkColors, lightColors, typeScale, type Colors, type TypeScale } from './tokens';

export type Appearance = 'system' | 'light' | 'dark';

type ThemeState = {
  colors: Colors;
  type: TypeScale;
  appearance: Appearance;
  setAppearance: (a: Appearance) => void;
};

const ThemeContext = createContext<ThemeState>({ colors: lightColors, type: typeScale, appearance: 'system', setAppearance: () => {} });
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
      type: typeScale,
      appearance,
      setAppearance: (a) => {
        setAppearanceState(a);
        AsyncStorage.setItem(key, a).catch(() => {});
      },
    };
  }, [appearance, system]);

  // Na web, as barras de deslocamento finas e discretas da direção do Juice,
  // em todo o lado. Sem isto, com as barras sempre à vista (um rato ligado ao
  // Mac), cada lista tinha uma barra larga e escura.
  const scrollbar = value.colors.scrollbar;
  const selection = value.colors.selection;
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    let tag = document.getElementById('palo-scrollbars');
    if (!tag) {
      tag = document.createElement('style');
      tag.id = 'palo-scrollbars';
      document.head.appendChild(tag);
    }
    // E como numa app do Mac, o texto da interface não se seleciona (arrastar
    // tarefas deixava-o pintado de azul); só o que se escreve: campos e notas.
    tag.textContent = [
      `* { scrollbar-width: thin; scrollbar-color: ${scrollbar} transparent; }`,
      'body { -webkit-user-select: none; user-select: none; }',
      'input, textarea, [contenteditable]:not([contenteditable="false"]) { -webkit-user-select: text; user-select: text; }',
      `input::selection, textarea::selection { background-color: ${selection}; }`,
      // Várias linhas de uma nota: a seleção é pintada pela nota, não por cada campo.
      '[data-note-range] textarea::selection { background-color: transparent; }',
    ].join('\n');
  }, [scrollbar, selection]);

  // O fundo da página e a cor da barra do browser seguem o tema escolhido na
  // app, não só o do sistema.
  const bg = value.colors.bg;
  const dark = value.colors.dark;
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.remove());
    const meta = document.createElement('meta');
    meta.name = 'theme-color';
    meta.content = bg;
    document.head.appendChild(meta);
    document.documentElement.style.backgroundColor = bg;
    document.body.style.backgroundColor = bg;
    document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
  }, [bg, dark]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export const useTheme = () => useContext(ThemeContext);
export const useColors = () => useContext(ThemeContext).colors;
export const useType = () => useContext(ThemeContext).type;
