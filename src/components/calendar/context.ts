import { createContext, useContext } from 'react';
import { Platform } from 'react-native';

import type { Entry } from './model';

export type Rect = { x: number; y: number; width: number; height: number };

/** Onde larga um arrasto: um dia e, na grelha das horas, a hora. No mês a hora da tarefa fica a mesma. */
export type Target = { day: Date; minutes: number | null; keepTime?: boolean };

/** A grelha à vista diz que dia e que hora estão por baixo de um ponto do ecrã. */
export type Grid = { prepare: () => void | Promise<void>; hit: (x: number, y: number, top: number) => Target | null };

/** O que se arrasta, para onde, e o tamanho que tinha (o fantasma copia-o). */
export type Drag = { entry: Entry; target: Target | null; width: number; height: number };

type Calendar = {
  selected: Date;
  select: (d: Date) => void;
  /** A tarefa aberta num popover, para a realçar na grelha. */
  openKey: string | null;
  openEntry: (entry: Entry, anchor: Rect) => void;
  openDay: (day: Date, anchor: Rect) => void;
  /** Uma tarefa nova nesse dia (e hora, com a duração), aberta junto ao `anchor`. */
  create: (day: Date, minutes: number | null, anchor: Rect, duration?: number) => void;
  drag: Drag | null;
  dragStart: (entry: Entry, x: number, y: number, rect: Rect) => void;
  dragMove: (x: number, y: number) => void;
  dragEnd: () => void;
  registerGrid: (g: Grid | null) => void;
  /** As áreas escondidas na vista à vista (no dia, nenhuma). */
  hidden: ReadonlySet<string>;
};

export const CalendarContext = createContext<Calendar | null>(null);

export function useCalendar() {
  const c = useContext(CalendarContext);
  if (!c) throw new Error('useCalendar fora do calendário');
  return c;
}

type Measurable = {
  getBoundingClientRect?: () => DOMRect;
  measureInWindow?: (cb: (x: number, y: number, w: number, h: number) => void) => void;
};

/** A posição de um elemento no ecrã: síncrona na web, um frame depois no resto. */
export function measure(node: unknown): Promise<Rect> {
  const n = node as Measurable | null;
  if (!n) return Promise.resolve({ x: 0, y: 0, width: 0, height: 0 });
  if (Platform.OS === 'web' && n.getBoundingClientRect) {
    const r = n.getBoundingClientRect();
    return Promise.resolve({ x: r.x, y: r.y, width: r.width, height: r.height });
  }
  return new Promise((resolve) => n.measureInWindow?.((x, y, width, height) => resolve({ x, y, width, height })));
}

export const rectNow = (node: unknown): Rect | null => {
  const n = node as Measurable | null;
  if (!n?.getBoundingClientRect) return null;
  const r = n.getBoundingClientRect();
  return { x: r.x, y: r.y, width: r.width, height: r.height };
};
