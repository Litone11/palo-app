import { Platform, type TextStyle } from 'react-native';

/**
 * Os tokens de design. Tudo o que é cor, tamanho, espaço ou movimento sai
 * daqui — um ecrã que escreve um número à mão está a inventar um token.
 */

// ── Cor ───────────────────────────────────────────────────────────────────────
// A paleta vem da direção do Juice: grafites neutros, um só azul para o que se
// faz, e cor só onde quer dizer alguma coisa — prioridade, estado de um
// projeto, a área. O conteúdo assenta no fundo, a sidebar e a
// barra de topo são um tom abaixo, e só o que flutua sobe.
const ramps = {
  bg: ['#FFFFFF', '#18191B'],
  sidebar: ['#F5F6F8', '#151617'],
  /** A barra de topo dos ecrãs largos. */
  titlebar: ['#FAFAFA', '#101112'],
  /** O que flutua: popovers, folhas, a tarefa aberta. */
  raised: ['#FFFFFF', '#202124'],
  /** Os cartões dos projetos no Painel. */
  card: ['#FFFFFF', '#1B1D1F'],
  /** Fundos discretos: a faixa da revisão, o botão secundário. */
  surface: ['#F6F7F9', '#202124'],
  /** A barra de botões no fundo do cartão de uma tarefa, no calendário. */
  bar: ['#F1F3F6', '#1B1C1E'],
  /** Fundo de um campo ou de um controlo segmentado. */
  well: ['#ECEDF0', '#252629'],
  /** O botão discreto ("Começar revisão"). */
  chip: ['#E8EAEE', '#2C2E31'],
  chipHover: ['#DCDFE5', '#36383C'],

  // A tarefa aberta: um cartão com um contorno mais claro, botões discretos que
  // acendem a azul quando têm valor, e a pasta sempre a azul.
  /** O contorno do cartão de uma tarefa aberta. */
  raisedBorder: ['#DCDFE4', '#333538'],
  /** Um botão da barra da tarefa aberta, sem valor ("Repetir"). */
  chipQuiet: ['#0F172A09', '#FFFFFF09'],
  /** O mesmo botão com valor ("Hoje", "Sex, 31 out"). */
  chipOn: ['#267FD424', '#3694E724'],
  chipOnBorder: ['#267FD440', '#3694E740'],
  chipOnText: ['#1A5EB8', '#8CC0FF'],
  /** A pasta da tarefa aberta. */
  folderChip: ['#267FD41F', '#3694E71F'],
  folderChipHover: ['#267FD433', '#3694E733'],
  folderChipText: ['#1F6EB9', '#7EB8F5'],
  folderChipTextHover: ['#1A5EB8', '#A4D0FF'],
  /** Um passo com o rato por cima. */
  hoverSoft: ['#0F172A06', '#FFFFFF08'],
  /** O botão de apagar com o rato por cima. */
  dangerHover: ['#D9483B24', '#ED6A5E24'],
  hover: ['#0000000A', '#FFFFFF0A'],
  pressed: ['#00000012', '#FFFFFF12'],
  selected: ['#ECEDF0', '#252629'],
  /** A linha por baixo de um cabeçalho e à volta do que tem caixa. */
  separator: ['#E6E8EC', '#252729'],
  border: ['#E6E8EC', '#252729'],
  /** O contorno de um cartão com o rato por cima. */
  borderHover: ['#D3D6DC', '#323539'],
  /** A barra de deslocamento, fina e sem calha (na web). */
  scrollbar: ['#D3D6DC', '#2A2C2F'],
  /** A linha fina entre duas linhas de uma lista. */
  rowLine: ['#EFF0F3', '#202224'],
  /** O fundo de uma barra de progresso. */
  track: ['#E6E8EC', '#2A2C2F'],

  text: ['#18191B', '#E8E9E9'],
  textSecondary: ['#575A60', '#8D8F91'],
  textTertiary: ['#767980', '#85878A'],
  /** Etiquetas pequenas, cabeçalhos de tabela, placeholders. */
  textQuaternary: ['#8D9098', '#77797D'],
  /** O texto de uma entrada da sidebar que não está aberta. */
  textSidebar: ['#5C5F66', '#8A8B8E'],
  /** Os ícones da sidebar. */
  iconSidebar: ['#858890', '#77797D'],
  /** O contorno de um visto por marcar. */
  control: ['#C5C9D0', '#4A4D52'],

  accent: ['#267FD4', '#3289D9'],
  accentHover: ['#1F6EB9', '#2B7BC6'],
  /** O azul em ícones e texto: o ícone da página aberta, uma ligação. */
  accentText: ['#267FD4', '#3694E7'],
  accentSoft: ['#267FD41A', '#3694E71F'],
  onAccent: ['#FFFFFF', '#FFFFFF'],
  danger: ['#D9483B', '#ED6A5E'],
  dangerSoft: ['#D9483B1A', '#ED6A5E1F'],
  /** Vermelho cheio por baixo de texto branco (o dia de hoje no calendário): 4,5:1 nos dois temas. */
  dangerFill: ['#C43D36', '#C9433C'],
  onDanger: ['#FFFFFF', '#FFFFFF'],
  warning: ['#C99718', '#E0B53C'],
  success: ['#2E8564', '#52A886'],

  // As prioridades são três azuis, do mais forte ao mais calmo; o vermelho
  // fica para o que se apaga.
  p1: ['#1A5EB8', '#8CC0FF'],
  p1Soft: ['#1F6FD61F', '#1F6FD638'],
  p2: ['#167399', '#7BD2F2'],
  p2Soft: ['#2490BD1F', '#36A7D32E'],
  p3: ['#1F7365', '#7BD6C7'],
  p3Soft: ['#2F8F7F1F', '#4AA99A2E'],

  /** Uma tarefa feita: o visto verde e o título riscado. */
  doneText: ['#3D7A62', '#568974'],
  doneFill: ['#DFF2EA', '#345446'],
  doneCheck: ['#2E8564', '#52A886'],

  /** O estado de um projeto: por começar, em curso, em revisão. */
  statusIdle: ['#8A8D90', '#8A8D90'],
  statusActive: ['#2894C2', '#36A7D3'],
  statusReview: ['#C99718', '#E0B53C'],

  // O calendário: hoje num azul quase nada, o "dia todo" um tom abaixo, as
  // tarefas com hora num azul transparente (ou na cor da área).
  /** A linha "dia todo" da semana. */
  allDay: ['#FAFAFB', '#161719'],
  /** O dia de hoje: no cabeçalho e no mês, no "dia todo" e nas horas. */
  todayHead: ['#267FD40D', '#3694E70D'],
  todayAllDay: ['#267FD409', '#3694E709'],
  todayTrack: ['#267FD406', '#3694E706'],
  /** Sábado e domingo: um tom ao lado dos dias úteis, na semana e no mês. */
  weekend: ['#0F172A08', '#FFFFFF08'],
  /**
   * As linhas da grelha do calendário: o mesmo tom do rowLine, mas
   * transparente, para continuarem a ver-se por cima do fim de semana e de hoje.
   */
  gridLine: ['#0F172A11', '#FFFFFF0A'],
  /** Os dias de outro mês, na vista do mês. */
  otherMonth: ['#00000006', '#00000024'],
  /** Uma tarefa com hora na grelha. */
  event: ['#267FD414', '#3694E724'],
  eventHover: ['#267FD421', '#3694E736'],
  eventBorder: ['#267FD440', '#3694E757'],
  eventBorderHover: ['#267FD466', '#3694E780'],
  eventTime: ['#1F6EB9', '#9EC9F5'],

  scrim: ['#0F172A33', '#00000080'],
  shadow: ['#0F172A', '#000000'],
} as const;

export type Colors = { [K in keyof typeof ramps]: string } & { dark: boolean };

/** Uma cor de pasta ("#5E9478") com transparência, para os fundos das tarefas no calendário. */
export function withAlpha(hex: string, alpha: number): string {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return hex;
  return `${hex}${Math.round(Math.max(0, Math.min(1, alpha)) * 255).toString(16).padStart(2, '0')}`;
}

/**
 * É um telemóvel (a PWA no iPhone)? Decide-se pelo tamanho do ecrã, não da
 * janela, para o Mac não mudar ao encolher a janela.
 */
export const phoneScreen = typeof window !== 'undefined' && !!window.screen && Math.min(window.screen.width, window.screen.height) < 600;

/**
 * No telemóvel, o escuro da direção do Juice, inteiro e neutro: fundo quase
 * preto, e tudo o que fica por cima (cartões, menus, botões, campos) em
 * cinzentos sem azul, um degrau de cada vez, para não destoar do fundo.
 */
const phoneNight: Partial<Record<keyof typeof ramps, string>> = {
  bg: '#0A0A0B',
  sidebar: '#0A0A0B',
  titlebar: '#0A0A0B',
  card: '#151517',
  surface: '#151517',
  raised: '#1C1C1E',
  bar: '#1C1C1E',
  well: '#1C1C1E',
  selected: '#1C1C1E',
  chip: '#2A2A2D',
  chipHover: '#333336',
  raisedBorder: '#2C2C2F',
  separator: '#232325',
  border: '#232325',
  borderHover: '#2E2E31',
  rowLine: '#1F1F21',
  track: '#262628',
  scrollbar: '#2A2A2D',
  text: '#F2F2F4',
  textSecondary: '#A1A1A6',
  textTertiary: '#8E8E93',
  textQuaternary: '#6E6E73',
  textSidebar: '#A1A1A6',
  iconSidebar: '#8E8E93',
  control: '#6E6E73',
};

const build = (dark: boolean): Colors =>
  ({
    ...Object.fromEntries(Object.entries(ramps).map(([k, [light, night]]) => [k, dark ? night : light])),
    ...(dark && phoneScreen ? phoneNight : {}),
    dark,
  }) as Colors;

export const lightColors = build(false);
export const darkColors = build(true);

// ── Tipografia ───────────────────────────────────────────────────────────────
// Inter em todo o lado, como na direção do Juice. Na web a pilha cai para a
// fonte do sistema se a Inter ainda não tiver chegado.
type Weight = '400' | '500' | '600' | '700';

const interFamily: Record<Weight, string> = {
  '400': 'Inter_400Regular',
  '500': 'Inter_500Medium',
  '600': 'Inter_600SemiBold',
  '700': 'Inter_700Bold',
};

export function font(weight: Weight = '400'): TextStyle {
  if (Platform.OS === 'web') {
    return { fontFamily: `${interFamily[weight]}, -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif`, fontWeight: weight };
  }
  return { fontFamily: interFamily[weight] };
}

/**
 * Duas escalas com os mesmos nomes. A larga é a do Juice, densa como uma app
 * de secretária (linhas de 12,5, títulos de 24). A do telemóvel é a mesma
 * família com tamanhos para o polegar.
 */
const wideType = {
  /** Título de página (a saudação do Painel). */
  largeTitle: { ...font('600'), fontSize: 24, lineHeight: 29, letterSpacing: -0.6 },
  /** O número do dia no calendário. */
  title: { ...font('600'), fontSize: 20, lineHeight: 25, letterSpacing: -0.4 },
  /** Cabeçalho de secção. */
  headline: { ...font('600'), fontSize: 13, lineHeight: 18, letterSpacing: -0.1 },
  /** Texto de leitura (notas). */
  body: { ...font('400'), fontSize: 13, lineHeight: 20 },
  /** Uma linha de lista. */
  row: { ...font('400'), fontSize: 12.5, lineHeight: 17 },
  rowStrong: { ...font('500'), fontSize: 12.5, lineHeight: 17 },
  /** O nome da página na barra de topo. */
  crumb: { ...font('600'), fontSize: 12.5, lineHeight: 16, letterSpacing: -0.1 },
  /** Botões e controlos. */
  control: { ...font('500'), fontSize: 11.5, lineHeight: 15 },
  /** Metadados por baixo ou ao lado de uma linha. */
  meta: { ...font('400'), fontSize: 11.5, lineHeight: 15 },
  /** Contagens, percentagens, a área de um projeto. */
  small: { ...font('400'), fontSize: 11, lineHeight: 14 },
  /** Etiquetas de secção pequenas, em minúsculas. */
  label: { ...font('500'), fontSize: 11, lineHeight: 14, letterSpacing: 0.2 },
  /** P1, P2, P3. */
  badge: { ...font('600'), fontSize: 10.5, lineHeight: 13 },
} satisfies Record<string, TextStyle>;

export type TypeStyle = keyof typeof wideType;
export type TypeScale = Record<TypeStyle, TextStyle>;

const phoneType: TypeScale = {
  largeTitle: { ...font('500'), fontSize: 34, lineHeight: 40, letterSpacing: -1.2 },
  title: { ...font('600'), fontSize: 20, lineHeight: 25, letterSpacing: -0.4 },
  headline: { ...font('600'), fontSize: 17, lineHeight: 22, letterSpacing: -0.2 },
  body: { ...font('400'), fontSize: 16, lineHeight: 24 },
  row: { ...font('400'), fontSize: 15, lineHeight: 20 },
  rowStrong: { ...font('500'), fontSize: 15, lineHeight: 20 },
  crumb: { ...font('600'), fontSize: 15, lineHeight: 20, letterSpacing: -0.1 },
  control: { ...font('500'), fontSize: 14, lineHeight: 18 },
  meta: { ...font('400'), fontSize: 13, lineHeight: 18 },
  small: { ...font('400'), fontSize: 12, lineHeight: 16 },
  label: { ...font('500'), fontSize: 12, lineHeight: 15, letterSpacing: 0.2 },
  badge: { ...font('600'), fontSize: 11, lineHeight: 14 },
};

export const typeScale = { wide: wideType as TypeScale, phone: phoneType };

/** Algarismos da mesma largura — datas e contagens não dançam. */
export const tabular: TextStyle = { fontVariant: ['tabular-nums'] };

// ── Espaço e forma ───────────────────────────────────────────────────────────
/** Grelha de 4 pt. */
export const space = { 1: 4, 2: 8, 3: 12, 4: 16, 5: 20, 6: 24, 8: 32, 10: 40, 12: 48 } as const;

/** Os cantos do Juice: etiqueta 5, entrada da sidebar 6, botão 7, faixa 8, cartão 10, janela 12. */
/**
 * As cores com significado no telemóvel: o verde do + e do progresso, e os
 * ícones da frase do dia. Iguais no claro e no escuro.
 */
export const hue = { green: '#34C77B', blue: '#4C9EFF', orange: '#FF9F43', purple: '#A98BFF' } as const;

/** Num telemóvel (a PWA no iPhone) os cantos são bem redondos, como no iOS. */

export const radius = phoneScreen
  ? ({ xs: 6, sm: 8, button: 10, banner: 12, md: 14, lg: 16, xl: 22, full: 999 } as const)
  : ({ xs: 5, sm: 6, button: 7, banner: 8, md: 10, lg: 12, xl: 12, full: 999 } as const);

export const layout = {
  /** Altura mínima de uma linha: o alvo de toque. */
  rowHeight: 44,
  /** Largura máxima das listas, para não se lerem de ponta a ponta do monitor. */
  readingWidth: 720,
  sidebarWidth: 224,
  /** A largura do Painel. */
  dashboardWidth: 920,
  /** A partir daqui há sidebar em vez de navegação em pilha. */
  wideBreakpoint: 800,
  pageInsetPhone: 20,
  pageInsetWide: 36,
} as const;

// ── Elevação ────────────────────────────────────────────────────────────────
// Só o que flutua tem sombra. Na web as sombras do RN viram box-shadow.
export function elevation(level: 1 | 2 | 3, c: Colors) {
  const strength = c.dark ? [0.4, 0.45, 0.45][level - 1] : [0.06, 0.1, 0.12][level - 1];
  const blur = [6, 16, 30][level - 1];
  return {
    shadowColor: c.shadow,
    shadowOpacity: strength,
    shadowRadius: blur,
    shadowOffset: { width: 0, height: level * 2 },
    elevation: level * 4,
  };
}
