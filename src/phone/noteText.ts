import { continuation, isList, parseLine, serialize, type Block, type BlockKind } from '../lib/markdown';

/**
 * O texto de uma nota enquanto se escreve: uma linha de markdown por linha,
 * cada uma com uma chave que não muda, para o cursor ficar onde está quando
 * as linhas à volta aparecem e desaparecem.
 */
export type Line = { key: number; text: string };
export type Caret = { key: number; at: number };
/** O que uma tecla faz: as linhas novas e, se o cursor mudar de sítio, para onde vai. */
export type Edit = { lines: Line[]; caret?: Caret };

let last = 0;
const line = (text: string): Line => ({ key: ++last, text });

export const toLines = (body: string): Line[] => body.split('\n').map(line);
export const toBody = (lines: Line[]) => lines.map((l) => l.text).join('\n');
/** Uma linha não muda: troca-se por outra. Por isso lê-se só uma vez, e quem a desenha recebe sempre o mesmo. */
const read = new WeakMap<Line, Block>();
export function blockOf(l: Line): Block {
  let b = read.get(l);
  if (!b) read.set(l, (b = parseLine(l.text)));
  return b;
}

/** O texto mudou noutro aparelho: as linhas que ficaram iguais, em cima e em baixo, guardam a chave. */
export function adopt(lines: Line[], body: string): Line[] {
  const next = body.split('\n');
  let a = 0;
  while (a < lines.length && a < next.length && lines[a].text === next[a]) a++;
  let b = 0;
  while (b < lines.length - a && b < next.length - a && lines[lines.length - 1 - b].text === next[next.length - 1 - b]) b++;
  return [...lines.slice(0, a), ...next.slice(a, next.length - b).map(line), ...lines.slice(lines.length - b)];
}

const at = (lines: Line[], key: number) => lines.findIndex((l) => l.key === key);
const swap = (lines: Line[], i: number, ...by: Line[]) => [...lines.slice(0, i), ...by, ...lines.slice(i + 1)];
const set = (l: Line, b: Block): Line => ({ ...l, text: serialize(b) });

/** Escrever numa linha. "# ", "- ", "1. " ou "[] " no início transformam-na; colar várias linhas parte-a. */
export function type(lines: Line[], key: number, text: string): Edit {
  const i = at(lines, key);
  if (i < 0) return { lines };
  const b = blockOf(lines[i]);
  const parts = text.replace(/\r\n?/g, '\n').split('\n');
  if (parts.length === 1) {
    const next = parseLine(serialize({ ...b, text }));
    const caret = next.kind !== b.kind ? { key, at: next.text.length } : undefined;
    return { lines: swap(lines, i, set(lines[i], next)), caret };
  }
  const rest = parts.slice(1).map(line);
  const end = rest[rest.length - 1];
  return { lines: swap(lines, i, set(lines[i], { ...b, text: parts[0] }), ...rest), caret: { key: end.key, at: blockOf(end).text.length } };
}

/** Enter: parte a linha no cursor. As listas continuam; numa linha de lista vazia, sai-se da lista. */
export function enter(lines: Line[], key: number, cursor: number): Edit {
  const i = at(lines, key);
  if (i < 0) return { lines };
  const b = blockOf(lines[i]);
  if (!b.text && (isList(b) || b.kind === 'quote')) return { lines: swap(lines, i, { key, text: '' }), caret: { key, at: 0 } };
  if (cursor === 0 && b.text) return { lines: swap(lines, i, line(''), lines[i]), caret: { key, at: 0 } };
  const tail = line(serialize(continuation(b, b.text.slice(cursor))));
  return { lines: swap(lines, i, set(lines[i], { ...b, text: b.text.slice(0, cursor) }), tail), caret: { key: tail.key, at: 0 } };
}

/** Apagar no início de uma linha: primeiro volta a ser texto, depois junta-se à de cima. Uma tarefa não se junta a nada. */
export function erase(lines: Line[], key: number, fixed: (l: Line) => boolean, hidden: (l: Line) => boolean): Edit | null {
  const i = at(lines, key);
  if (i < 0) return null;
  const b = blockOf(lines[i]);
  if (b.kind !== 'p') return { lines: swap(lines, i, { key, text: b.text }), caret: { key, at: 0 } };
  let p = i - 1;
  while (p >= 0 && hidden(lines[p])) p--;
  if (p < 0) return null;
  const above = lines[p];
  if (fixed(above)) {
    if (b.text) return null;
    // Por cima está uma tarefa, que não tem cursor: vai para a linha escrita mais perto.
    const next = swap(lines, i);
    let up = p;
    while (up >= 0 && (fixed(lines[up]) || hidden(lines[up]))) up--;
    return { lines: next, caret: up >= 0 ? { key: lines[up].key, at: blockOf(lines[up]).text.length } : undefined };
  }
  const to = blockOf(above);
  const merged = set(above, { ...to, text: to.text + b.text });
  return { lines: [...lines.slice(0, p), merged, ...lines.slice(p + 1, i), ...lines.slice(i + 1)], caret: { key: above.key, at: to.text.length } };
}

/** Muda o que uma linha é; carregar outra vez no mesmo volta a ser texto. */
export function turn(lines: Line[], key: number, kind: BlockKind): Edit {
  const i = at(lines, key);
  if (i < 0) return { lines };
  const b = blockOf(lines[i]);
  return { lines: swap(lines, i, set(lines[i], { ...b, kind: b.kind === kind ? 'p' : kind, checked: false, taskId: null })), caret: { key, at: b.text.length } };
}

/** Mete uma linha a seguir a outra, ou no fim. Uma linha vazia dá-lhe o lugar. */
export function insert(lines: Line[], after: number | null, text: string): { lines: Line[]; key: number } {
  const found = after === null ? -1 : at(lines, after);
  const i = found < 0 ? lines.length - 1 : found;
  const made = line(text);
  return { lines: i >= 0 && !lines[i].text ? swap(lines, i, made) : [...lines.slice(0, i + 1), made, ...lines.slice(i + 1)], key: made.key };
}

export const flat = (s: string) => s.replace(/\s+/g, ' ').trim();
export const taskLine = (t: { id: string; title: string; is_completed: boolean }) => serialize({ kind: 'check', text: flat(t.title), checked: t.is_completed, n: 0, taskId: t.id });

/** Os números de uma lista numerada seguem a ordem, mesmo que o texto diga outra coisa. */
export function numbers(blocks: Block[]): number[] {
  const out: number[] = [];
  blocks.forEach((b, i) => out.push(b.kind !== 'number' ? 0 : blocks[i - 1]?.kind === 'number' ? out[i - 1] + 1 : b.n || 1));
  return out;
}

const months = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

/** "Agora mesmo", "Há 40 minutos", "Ontem", "Há 3 dias", "12 nov". */
export function ago(iso: string, now = new Date()): string {
  const then = new Date(iso);
  const minutes = Math.floor((now.getTime() - then.getTime()) / 60000);
  const many = (n: number, one: string) => `Há ${n} ${one}${n === 1 ? '' : 's'}`;
  if (minutes < 1) return 'Agora mesmo';
  if (minutes < 60) return many(minutes, 'minuto');
  const start = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((start(now) - start(then)) / 86400000);
  if (days < 1) return many(Math.floor(minutes / 60), 'hora');
  if (days === 1) return 'Ontem';
  if (days < 14) return many(days, 'dia');
  return `${then.getDate()} ${months[then.getMonth()]}${then.getFullYear() === now.getFullYear() ? '' : ` ${then.getFullYear()}`}`;
}
