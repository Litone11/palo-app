import { useLayoutEffect, useState, type RefObject } from 'react';
import { StyleSheet, View, type TextInputInstance } from 'react-native';

import { useColors } from '@/theme/theme';

/**
 * Medir o texto dos campos da nota. O browser não diz onde está cada letra de
 * um `textarea`, por isso mede-se numa cópia invisível, com o mesmo tipo de
 * letra e a mesma largura.
 */
type Rect = { left: number; top: number; width: number; height: number };

const copied = [
  'fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'fontVariant', 'fontFeatureSettings', 'fontKerning', 'letterSpacing', 'wordSpacing',
  'lineHeight', 'textAlign', 'textTransform', 'textIndent', 'tabSize', 'direction', 'whiteSpace', 'wordBreak', 'overflowWrap',
] as const;

function measured<T>(el: HTMLTextAreaElement, read: (text: Text, box: DOMRect, line: number) => T): T {
  const box = el.getBoundingClientRect();
  const look = getComputedStyle(el);
  const copy = document.createElement('div');
  for (const k of copied) copy.style[k] = look[k];
  Object.assign(copy.style, { position: 'fixed', left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, visibility: 'hidden', pointerEvents: 'none' });
  const text = document.createTextNode(el.value);
  copy.appendChild(text);
  document.body.appendChild(copy);
  try {
    return read(text, box, parseFloat(look.lineHeight) || box.height);
  } finally {
    copy.remove();
  }
}

const rectsOf = (text: Text, start: number, end: number) => {
  const range = document.createRange();
  range.setStart(text, start);
  range.setEnd(text, end);
  return [...range.getClientRects()];
};
/** Em que linha do ecrã, dentro do campo, está um retângulo. */
const rowOf = (r: DOMRect, box: DOMRect, line: number) => Math.max(0, Math.floor((r.top + r.height / 2 - box.top) / line));
/** Não parar a meio de um emoji. */
const whole = (s: string, at: number) => (at > 0 && at < s.length && /[\uDC00-\uDFFF]/.test(s[at]) && /[\uD800-\uDBFF]/.test(s[at - 1]) ? at - 1 : at);

/** A posição do texto mais perto de um ponto do ecrã. */
export function offsetAt(el: HTMLTextAreaElement, x: number, y: number): number {
  return measured(el, (text, box, line) => {
    const row = Math.floor((Math.min(Math.max(y, box.top), box.bottom - 1) - box.top) / line);
    let lo = 0;
    let hi = text.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      const r = rectsOf(text, mid, mid + 1).pop();
      const at = r ? rowOf(r, box, line) : 0;
      if (r && (at > row || (at === row && r.left + r.width / 2 > x))) hi = mid;
      else lo = mid + 1;
    }
    // No fim de uma linha partida, antes do espaço: depois dele já é a linha de baixo.
    const next = lo < text.length ? rectsOf(text, lo, lo + 1).pop() : undefined;
    if (lo > 0 && next && rowOf(next, box, line) > row && /\s/.test(el.value[lo - 1])) lo -= 1;
    return whole(el.value, lo);
  });
}

/** Onde está o cursor numa posição: o x e o meio da linha, e se é a primeira ou a última do campo. */
export function caretAt(el: HTMLTextAreaElement, at: number) {
  return measured(el, (text, box, line) => {
    const next = at < text.length ? rectsOf(text, at, at + 1).pop() : undefined;
    const prev = !next && at > 0 ? rectsOf(text, at - 1, at).pop() : undefined;
    const r = next ?? prev;
    const row = r ? rowOf(r, box, line) : 0;
    return {
      x: next ? next.left : prev ? prev.right : box.left,
      y: box.top + (row + 0.5) * line,
      line,
      first: row === 0,
      last: box.top + (row + 1.5) * line > box.bottom,
    };
  });
}

/** O que se pinta por trás do texto selecionado de um campo, uma faixa por linha do ecrã. */
function bands(el: HTMLTextAreaElement, start: number, end: number, newline: boolean): Rect[] {
  return measured(el, (text, box, line) => {
    const rows = new Map<number, { left: number; right: number }>();
    if (end > start) {
      for (const r of rectsOf(text, start, end)) {
        const row = rowOf(r, box, line);
        const was = rows.get(row);
        rows.set(row, { left: Math.min(was?.left ?? r.left, r.left), right: Math.min(box.right, Math.max(was?.right ?? r.right, r.right)) });
      }
    }
    // O fim da linha também está selecionado: uma ponta a mais, que é o que se vê numa linha vazia.
    if (newline) {
      const end = [...rows.keys()].pop();
      if (end !== undefined) rows.get(end)!.right += 6;
      else {
        const prev = text.length ? rectsOf(text, text.length - 1, text.length).pop() : undefined;
        const left = prev?.right ?? box.left;
        rows.set(prev ? rowOf(prev, box, line) : 0, { left, right: left + 6 });
      }
    }
    return [...rows].map(([row, r]) => ({ left: el.offsetLeft + r.left - box.left, top: el.offsetTop + row * line, width: r.right - r.left, height: line }));
  });
}

/**
 * A seleção de uma linha quando se selecionam várias. Cada linha da nota é um
 * campo, e o browser só pinta a seleção de um de cada vez.
 */
export function SelectedText({ inputs, i, start, end, newline }: { inputs: RefObject<(TextInputInstance | null)[]>; i: number; start: number; end: number; newline: boolean }) {
  const c = useColors();
  const [rects, setRects] = useState<Rect[]>([]);
  useLayoutEffect(() => {
    const el = inputs.current[i] as unknown as HTMLTextAreaElement | null;
    if (!el) return;
    const paint = () => setRects(bands(el, start, end, newline));
    paint();
    const resized = new ResizeObserver(paint);
    resized.observe(el);
    return () => resized.disconnect();
  }, [inputs, i, start, end, newline]);
  return rects.map((r, k) => <View key={k} style={[styles.band, r, { backgroundColor: c.selection }]} />);
}

const styles = StyleSheet.create({
  band: { position: 'absolute', zIndex: -1, pointerEvents: 'none' },
});
