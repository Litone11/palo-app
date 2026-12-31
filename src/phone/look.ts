import { Platform } from 'react-native';

import type { Folder } from '@/lib/types';

/** As cores do telemóvel. É sempre escuro: a cor vem das áreas e dos projetos. */
export const C = {
  bg: '#121315',
  card: '#1C1D20',
  up: '#26282C',
  ink: '#F1F1F2',
  sec: '#A3A5AA',
  acc: '#5CC79C',
  /** O que se escreve por cima do verde. */
  on: '#0B2219',
  idle: '#4B4F56',
  dashed: '#55585F',
  danger: '#E58A93',
  toast: '#34363B',
  /** Um botão pousado num cartão. */
  soft: 'rgba(255, 255, 255, 0.09)',
  onInk: '#17181A',
  /** O realce do que se percebeu no texto. */
  markWhen: '#1F4468',
  markPriority: '#5A4520',
};

export const font = { display: 'Outfit_500Medium', regular: 'Inter_400Regular', medium: 'Inter_500Medium', bold: 'Inter_600SemiBold' } as const;

const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mix = (a: string, b: string, t: number) => {
  const [x, y] = [rgb(a), rgb(b)];
  return `#${x.map((v, i) => Math.round(v * t + y[i] * (1 - t)).toString(16).padStart(2, '0')).join('')}`;
};

/** Os tons de um sítio, tirados da cor dele: o cartão, o botão em cima do cartão, o contorno do visto, o texto calmo e a cor ela própria. `calm` é o texto corrido em cima do cartão. */
export type Tone = { fill: string; edge: string; ring: string; soft: string; dot: string; calm: string };
const plain: Tone = { fill: C.card, edge: C.up, ring: '#8B8E94', soft: C.sec, dot: '#8D8F91', calm: mix(C.sec, '#FFFFFF', 0.45) };
const tones = new Map<string, Tone>();

export function toneOf(folder: Pick<Folder, 'color_hex'> | null | undefined): Tone {
  const hex = folder?.color_hex;
  if (!hex || !/^#[0-9a-f]{6}$/i.test(hex)) return plain;
  let tone = tones.get(hex);
  if (!tone) {
    tone = { fill: mix(hex, C.bg, 0.26), edge: mix(hex, C.bg, 0.42), ring: mix(hex, '#FFFFFF', 0.78), soft: mix(hex, '#FFFFFF', 0.5), dot: hex, calm: mix(mix(hex, '#FFFFFF', 0.5), '#FFFFFF', 0.45) };
    tones.set(hex, tone);
  }
  return tone;
}

export const web = Platform.OS === 'web';
