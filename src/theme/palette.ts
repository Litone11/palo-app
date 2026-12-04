/**
 * A paleta azul e neutra da app Swift (`Palette.swift`), com os mesmos nomes.
 * Cada cor tem o tom claro e o escuro; o tema escolhe.
 */
const ramps = {
  void: ['#E8E8EB', '#08080A'],
  bg: ['#F6F6F7', '#0E0E10'],
  side: ['#EFEFF1', '#121214'],
  card: ['#FCFCFD', '#161618'],
  cardRaised: ['#FFFFFF', '#1C1C1F'],
  field: ['#FFFFFF', '#19191C'],
  iconWell: ['#EBEBEE', '#222226'],
  selection: ['#E5E7EE', '#1E2029'],
  track: ['#E4E4E8', '#26262A'],
  line: ['#E4E4E8', '#25252A'],
  rowLine: ['#ECECEF', '#1E1E21'],
  lineStrong: ['#D5D5DB', '#2E2E34'],
  text: ['#18181B', '#F4F4F5'],
  textRow: ['#27272A', '#E4E4E7'],
  textBody: ['#3F3F46', '#C9C9CF'],
  textSecondary: ['#52525B', '#A1A1AA'],
  textMuted: ['#62626B', '#8F8F98'],
  textFaint: ['#8D8D96', '#5F5F67'],
  textGhost: ['#A5A5AD', '#505058'],
  accent: ['#3F5BC8', '#5D74E2'],
  accentHover: ['#3249AE', '#7088EC'],
  accentText: ['#3550B8', '#9DAEF8'],
  accentLine: ['#C9D1F1', '#2E3766'],
  onAccent: ['#FFFFFF', '#FFFFFF'],
  overdue: ['#C2403A', '#EE7A71'],
  success: ['#2E7A57', '#5DBE8E'],
  warning: ['#9C6A12', '#DDA54C'],
  violet: ['#6A50B5', '#A891EE'],
  priority1: ['#C2403A', '#EE7A71'],
  priority2: ['#9C6A12', '#DDA54C'],
  priority3: ['#3550B8', '#9DAEF8'],
} as const;

export type Palette = { [K in keyof typeof ramps]: string } & {
  dark: boolean;
  accentSoft: string;
  overdueSoft: string;
};

const withAlpha = (hex: string, alpha: number) =>
  hex + Math.round(alpha * 255).toString(16).padStart(2, '0');

function build(dark: boolean): Palette {
  const colors = Object.fromEntries(Object.entries(ramps).map(([k, [l, d]]) => [k, dark ? d : l])) as {
    [K in keyof typeof ramps]: string;
  };
  return { ...colors, dark, accentSoft: withAlpha(colors.accent, 0.14), overdueSoft: withAlpha(colors.overdue, 0.14) };
}

export const lightPalette = build(false);
export const darkPalette = build(true);

export const radius = { sm: 6, md: 10, lg: 14 };
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };
