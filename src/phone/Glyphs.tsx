import type { ReactNode } from 'react';
import Svg, { Circle, Ellipse, Line, Path, Polygon, Polyline, Rect } from 'react-native-svg';

import { C } from './look';

const shapes = {
  star: <Polygon points="12 3 14.7 8.7 21 9.5 16.4 13.8 17.6 20 12 17 6.4 20 7.6 13.8 3 9.5 9.3 8.7" />,
  calendar: <><Rect x={3} y={4} width={18} height={17} rx={4} /><Line x1={16} y1={2} x2={16} y2={6} /><Line x1={8} y1={2} x2={8} y2={6} /><Line x1={3} y1={10} x2={21} y2={10} /></>,
  grid: <><Rect x={3} y={3} width={8} height={10} rx={2.5} /><Rect x={13} y={3} width={8} height={6} rx={2.5} /><Rect x={3} y={15} width={8} height={6} rx={2.5} /><Rect x={13} y={11} width={8} height={10} rx={2.5} /></>,
  note: <><Path d="M14 3H7a3 3 0 0 0-3 3v12a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3V9z" /><Polyline points="14 3 14 9 20 9" /><Line x1={8} y1={13} x2={16} y2={13} /><Line x1={8} y1={17} x2={13} y2={17} /></>,
  inbox: <><Polyline points="22 12 16 12 14 15 10 15 8 12 2 12" /><Path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z" /></>,
  plus: <><Line x1={12} y1={5} x2={12} y2={19} /><Line x1={5} y1={12} x2={19} y2={12} /></>,
  up: <><Line x1={12} y1={19} x2={12} y2={5} /><Polyline points="6 11 12 5 18 11" /></>,
  repeat: <><Polyline points="17 1 21 5 17 9" /><Path d="M3 11V9a4 4 0 0 1 4-4h14" /><Polyline points="7 23 3 19 7 15" /><Path d="M21 13v2a4 4 0 0 1-4 4H3" /></>,
  settings: <><Line x1={4} y1={8} x2={20} y2={8} /><Line x1={4} y1={16} x2={20} y2={16} /><Circle cx={9} cy={8} r={2.6} fill={C.card} /><Circle cx={15} cy={16} r={2.6} fill={C.card} /></>,
  back: <Polyline points="15 18 9 12 15 6" />,
  next: <Polyline points="9 18 15 12 9 6" />,
  down: <Polyline points="6 9 12 15 18 9" />,
  fold: <Polyline points="6 15 12 9 18 15" />,
  close: <><Line x1={6} y1={6} x2={18} y2={18} /><Line x1={18} y1={6} x2={6} y2={18} /></>,
  clock: <><Circle cx={12} cy={12} r={8} /><Polyline points="12 7.5 12 12 15 14" /></>,
  flag: <><Path d="M5 21V4" /><Path d="M5 4h12l-2.5 4.5L17 13H5" /></>,
  folder: <Path d="M3 7a2 2 0 0 1 2-2h4l2 2.5h8a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />,
  search: <><Circle cx={11} cy={11} r={7} /><Line x1={21} y1={21} x2={16.65} y2={16.65} /></>,
  more: <><Circle cx={5} cy={12} r={1.2} /><Circle cx={12} cy={12} r={1.2} /><Circle cx={19} cy={12} r={1.2} /></>,
  list: <><Line x1={9} y1={6} x2={20} y2={6} /><Line x1={9} y1={12} x2={20} y2={12} /><Line x1={9} y1={18} x2={20} y2={18} /><Line x1={4.5} y1={6} x2={4.51} y2={6} /><Line x1={4.5} y1={12} x2={4.51} y2={12} /><Line x1={4.5} y1={18} x2={4.51} y2={18} /></>,
  diary: <><Rect x={4} y={5} width={16} height={15} rx={3} /><Line x1={4} y1={10} x2={20} y2={10} /><Line x1={8.5} y1={3} x2={8.5} y2={6.5} /><Line x1={15.5} y1={3} x2={15.5} y2={6.5} /></>,
  box: <><Rect x={4} y={4} width={16} height={16} rx={4.5} /><Polyline points="8.5 12.2 11 14.7 15.7 9.6" /></>,
  quote: <Path d="M4 5h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1h-8l-5 4v-4H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z" />,
  link: <><Path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7" /><Path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7" /></>,
  newFolder: <><Path d="M3 7a2 2 0 0 1 2-2h4l2 2.5h8a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /><Line x1={12} y1={10.5} x2={12} y2={16} /><Line x1={9.25} y1={13.25} x2={14.75} y2={13.25} /></>,
  pencil: <><Path d="M4 20h4L19 9a2.1 2.1 0 0 0-3-3L5 17z" /><Line x1={14} y1={8} x2={17} y2={11} /></>,
  copy: <><Rect x={8} y={8} width={12} height={12} rx={3} /><Path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" /></>,
  heading: <><Polyline points="5 7 5 5 19 5 19 7" /><Line x1={12} y1={5} x2={12} y2={19} /><Line x1={9.5} y1={19} x2={14.5} y2={19} /></>,
  check: <Polyline points="5 12.5 10 17.5 19 7.5" />,
  trash: <><Polyline points="4 7 20 7" /><Path d="M18 7l-1 12a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2L6 7" /><Path d="M9 7V5a1.5 1.5 0 0 1 1.5-1.5h3A1.5 1.5 0 0 1 15 5v2" /></>,
} satisfies Record<string, ReactNode>;

export type GlyphName = keyof typeof shapes;

export function Glyph({ name, size = 20, color = C.ink, weight = 1.8 }: { name: GlyphName; size?: number; color?: string; weight?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={weight} strokeLinecap="round" strokeLinejoin="round">
      {shapes[name]}
    </Svg>
  );
}

/** A pata do logótipo: é o visto de uma tarefa feita e o rasto do dia. */
export function Paw({ size, color }: { size: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="4 10 92 86" fill={color}>
      <Path d="M50 48 C62 48 70 60 76 70 C82 80 80 90 70 91 C62 92 58 88 50 88 C42 88 38 92 30 91 C20 90 18 80 24 70 C30 60 38 48 50 48 Z" />
      <Ellipse cx={37} cy={27} rx={9} ry={12} />
      <Ellipse cx={63} cy={27} rx={9} ry={12} />
      <Ellipse cx={16} cy={51} rx={8} ry={11} transform="rotate(-25 16 51)" />
      <Ellipse cx={84} cy={51} rx={8} ry={11} transform="rotate(25 84 51)" />
    </Svg>
  );
}
