import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useContext, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Platform, useColorScheme, useWindowDimensions } from 'react-native';

import { darkColors, layout, lightColors, phoneScreen, typeScale, type Colors, type TypeScale } from './tokens';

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

  // Na web, as barras de deslocamento finas e discretas da direção do Juice,
  // em todo o lado. Sem isto, com as barras sempre à vista (um rato ligado ao
  // Mac), cada lista tinha uma barra larga e escura.
  const scrollbar = value.colors.scrollbar;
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
      // No telemóvel, sem barra nenhuma, como nas apps do iPhone.
      phoneScreen ? '* { scrollbar-width: none; } *::-webkit-scrollbar { display: none; }' : `* { scrollbar-width: thin; scrollbar-color: ${scrollbar} transparent; }`,
      'body { -webkit-user-select: none; user-select: none; }',
      'input, textarea, [contenteditable]:not([contenteditable="false"]) { -webkit-user-select: text; user-select: text; }',
    ].join('\n');
  }, [scrollbar]);

  // Na web (e na app instalada no ecrã principal do iPhone), a barra de estado
  // e o fundo da página seguem o tema escolhido na app, não só o do sistema:
  // com a app escura e o iPhone claro, a barra de cima ficava branca.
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

/**
 * A cor da faixa da barra de estado (as horas e a bateria) enquanto o ecrã
 * está aberto. Na PWA do iPhone a app desenha por baixo dessa barra
 * (black-translucent), e o StatusShade pinta a faixa: por defeito com a cor
 * da página, ou com a que um ecrã pedir aqui. Ao sair, volta à da página.
 */
export function useStatusBarColor(color: string) {
  useEffect(() => {
    setStatusColor(color);
    return () => setStatusColor(null);
  }, [color]);
}

/** A cor pedida por um ecrã para a barra de estado, ou null (a da página). */
export function useStatusBarRequest(): string | null {
  return useSyncExternalStore(subscribeStatus, () => statusColor, () => null);
}

let statusColor: string | null = null;
const statusListeners = new Set<() => void>();
const setStatusColor = (v: string | null) => {
  statusColor = v;
  statusListeners.forEach((l) => l());
};
const subscribeStatus = (l: () => void) => {
  statusListeners.add(l);
  return () => statusListeners.delete(l);
};

export const useTheme = () => useContext(ThemeContext);
export const useColors = () => useContext(ThemeContext).colors;
export const useType = () => useContext(ThemeContext).type;
/** Ecrã largo, sem cada componente ficar a ouvir o tamanho da janela. */
export const useDense = () => useContext(ThemeContext).dense;
