import { Platform, type TextStyle } from 'react-native';

/**
 * Os tokens de design. Tudo o que é cor, tamanho, espaço ou movimento sai
 * daqui — um ecrã que escreve um número à mão está a inventar um token.
 */

// ── Cor ───────────────────────────────────────────────────────────────────────
// Poucos degraus de propósito: o conteúdo assenta no fundo, a sidebar é um
// tom abaixo, e só o que flutua (popovers, folhas, a tarefa aberta) sobe.
// Cinzentos puros, sem tom azulado; a única cor da app é o vermelho dos
// prazos ultrapassados (e o âmbar da prioridade 2).
const ramps = {
  bg: ['#FFFFFF', '#161616'],
  sidebar: ['#F6F6F6', '#111111'],
  raised: ['#FFFFFF', '#212121'],
  well: ['#F2F2F2', '#272727'],
  hover: ['#0000000A', '#FFFFFF0D'],
  pressed: ['#00000012', '#FFFFFF17'],
  selected: ['#0000000F', '#FFFFFF14'],
  separator: ['#0000000F', '#FFFFFF12'],
  border: ['#00000017', '#FFFFFF1A'],

  text: ['#1A1A1A', '#F5F5F5'],
  // Secundário e terciário passam o AA (4,5:1) no fundo e na sidebar; o
  // quaternário é só para o que é decorativo e para os placeholders.
  textSecondary: ['#575757', '#A3A3A3'],
  textTertiary: ['#6E6E6E', '#8A8A8A'],
  textQuaternary: ['#A8A8A8', '#5E5E5E'],
  /** O contorno de um controlo vazio (o círculo da tarefa): 3:1, o mínimo para se ver o que é clicável. */
  control: ['#8F8F8F', '#707070'],

  // O acento é grafite: quase preto no claro, quase branco no escuro. O que
  // está por cima dele (o visto, o +) inverte com o tema.
  accent: ['#262626', '#E8E8E8'],
  accentText: ['#1A1A1A', '#F5F5F5'],
  accentSoft: ['#0000000D', '#FFFFFF14'],
  onAccent: ['#FFFFFF', '#161616'],
  danger: ['#C43D36', '#EE7A71'],
  dangerSoft: ['#C43D361A', '#EE7A7126'],
  /** Vermelho cheio por baixo de texto branco (o contador de atrasadas, o dia de hoje): 4,5:1 nos dois temas. */
  dangerFill: ['#C43D36', '#C9433C'],
  onDanger: ['#FFFFFF', '#FFFFFF'],
  warning: ['#9A6A10', '#DDA54C'],
  success: ['#287D54', '#5DBE8E'],

  scrim: ['#00000033', '#00000080'],
  shadow: ['#000000', '#000000'],
} as const;

export type Colors = { [K in keyof typeof ramps]: string } & { dark: boolean };

const build = (dark: boolean): Colors =>
  ({
    ...Object.fromEntries(Object.entries(ramps).map(([k, [light, night]]) => [k, dark ? night : light])),
    dark,
  }) as Colors;

export const lightColors = build(false);
export const darkColors = build(true);

// ── Tipografia ───────────────────────────────────────────────────────────────
// Fonte do sistema nos aparelhos Apple (SF); Inter no Android. Na web a pilha
// dá SF no Mac e Inter no resto (Windows incluído, onde o Segoe fica de reserva).
type Weight = '400' | '500' | '600' | '700';

const interFamily: Record<Weight, string> = {
  '400': 'Inter_400Regular',
  '500': 'Inter_500Medium',
  '600': 'Inter_600SemiBold',
  '700': 'Inter_700Bold',
};

export function font(weight: Weight = '400'): TextStyle {
  if (Platform.OS === 'ios' || Platform.OS === 'macos') return { fontWeight: weight };
  if (Platform.OS === 'web') {
    return { fontFamily: `-apple-system, BlinkMacSystemFont, ${interFamily[weight]}, "Segoe UI", system-ui, sans-serif`, fontWeight: weight };
  }
  return { fontFamily: interFamily[weight] };
}

export const type = {
  /** Título de página. */
  largeTitle: { ...font('700'), fontSize: 28, lineHeight: 34, letterSpacing: -0.5 },
  /** Título de página no telemóvel, quando encolhe. */
  title: { ...font('600'), fontSize: 20, lineHeight: 25, letterSpacing: -0.3 },
  /** Cabeçalho de secção. */
  headline: { ...font('600'), fontSize: 17, lineHeight: 22, letterSpacing: -0.2 },
  /** Texto de leitura (notas). */
  body: { ...font('400'), fontSize: 16, lineHeight: 24 },
  /** Uma linha de lista. */
  row: { ...font('400'), fontSize: 15, lineHeight: 20 },
  rowStrong: { ...font('500'), fontSize: 15, lineHeight: 20 },
  /** Botões e controlos. */
  control: { ...font('500'), fontSize: 14, lineHeight: 18 },
  /** Metadados por baixo ou ao lado de uma linha. */
  meta: { ...font('400'), fontSize: 13, lineHeight: 18 },
  /** Etiquetas de secção pequenas. */
  label: { ...font('600'), fontSize: 11, lineHeight: 14, letterSpacing: 0.6, textTransform: 'uppercase' },
} satisfies Record<string, TextStyle>;

export type TypeStyle = keyof typeof type;

/** Algarismos da mesma largura — datas e contagens não dançam. */
export const tabular: TextStyle = { fontVariant: ['tabular-nums'] };

// ── Espaço e forma ───────────────────────────────────────────────────────────
/** Grelha de 4 pt. */
export const space = { 1: 4, 2: 8, 3: 12, 4: 16, 5: 20, 6: 24, 8: 32, 10: 40, 12: 48 } as const;

export const radius = { sm: 6, md: 10, lg: 14, xl: 20, full: 999 } as const;

export const layout = {
  /** Altura mínima de uma linha: o alvo de toque. */
  rowHeight: 44,
  /** Largura máxima das listas, para não se lerem de ponta a ponta do monitor. */
  readingWidth: 720,
  sidebarWidth: 252,
  /** A partir daqui há sidebar em vez de navegação em pilha. */
  wideBreakpoint: 800,
  pageInsetPhone: 20,
  pageInsetWide: 48,
} as const;

// ── Elevação ────────────────────────────────────────────────────────────────
// Só o que flutua tem sombra. Na web as sombras do RN viram box-shadow.
export function elevation(level: 1 | 2 | 3, c: Colors) {
  const strength = c.dark ? [0.4, 0.5, 0.6][level - 1] : [0.06, 0.1, 0.16][level - 1];
  const blur = [6, 16, 32][level - 1];
  return {
    shadowColor: c.shadow,
    shadowOpacity: strength,
    shadowRadius: blur,
    shadowOffset: { width: 0, height: level * 2 },
    elevation: level * 4,
  };
}
