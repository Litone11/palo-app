import { parseLine, serialize, type Block } from './markdown';

/** Um sítio no corpo de uma nota: a linha e a posição no texto dela (sem a sintaxe). */
export type Pos = { i: number; at: number };
/** Um pedaço do corpo, do princípio para o fim. */
export type NoteRange = { from: Pos; to: Pos };

export const ordered = (a: Pos, b: Pos): NoteRange => (a.i < b.i || (a.i === b.i && a.at <= b.at) ? { from: a, to: b } : { from: b, to: a });

type Lines = {
  /** A linha é uma tarefa da app? Tem regras próprias: não se funde com texto. */
  isTask: (i: number) => boolean;
  /** A linha está escondida (a tarefa está no lixo)? Nem se copia nem se apaga. */
  isHidden: (i: number) => boolean;
};

/**
 * O texto de um pedaço da nota, em markdown. Com `links`, as tarefas apanhadas
 * por inteiro levam a ligação, para se poderem cortar e colar noutro sítio.
 */
export function rangeText(lines: string[], { from, to }: NoteRange, isHidden: Lines['isHidden'], links = false): string {
  const out: string[] = [];
  for (let i = from.i; i <= to.i; i++) {
    if (isHidden(i)) continue;
    const b = parseLine(lines[i]);
    const start = i === from.i ? from.at : 0;
    const end = i === to.i ? to.at : b.text.length;
    const text = b.text.slice(start, end);
    const whole = text === b.text;
    // Um bocado do meio de uma linha é só texto; do início, leva a sintaxe.
    out.push(start > 0 || (!text && !whole) ? text : serialize({ ...b, text, taskId: links && whole ? b.taskId : null }));
  }
  return out.join('\n');
}

/**
 * Troca um pedaço da nota por `insert` (vazio para apagar; com várias linhas,
 * lê cada uma como markdown). Uma tarefa apanhada por inteiro sai da nota; a
 * que só foi apanhada em parte fica, com o título mais curto.
 */
export function replaceRange(lines: string[], { from, to }: NoteRange, insert: string, { isTask, isHidden }: Lines) {
  const first = parseLine(lines[from.i]);
  const last = parseLine(lines[to.i]);
  const before = first.text.slice(0, from.at);
  const after = last.text.slice(to.at);
  const parts = insert.split('\n');
  const same = from.i === to.i;
  const out: Block[] = [];
  let caret: Pos;
  let keepFirst = false;
  let keepLast = false;

  if (same && isTask(from.i)) {
    // Dentro do título de uma tarefa não há linhas novas.
    const text = before + parts.join(' ');
    keepFirst = true;
    out.push({ ...first, text: text + after });
    caret = { i: from.i, at: text.length };
  } else {
    keepFirst = isTask(from.i) && from.at > 0;
    keepLast = isTask(to.i) && (to.at === 0 || after !== '');
    if (before || (same && !insert.includes('\n'))) out.push({ ...first, text: before + parts[0] });
    // A primeira linha foi toda: o que sobra da última fica como era.
    else if (parts.length === 1 && after && !keepLast) out.push({ ...last, text: parts[0] });
    else out.push(parseLine(parts[0]));
    out.push(...parts.slice(1).map(parseLine));

    const end = out[out.length - 1];
    caret = { i: from.i + out.length - 1, at: end.text.length };
    if (keepLast) {
      // Não sobrou nada antes da tarefa: não fica uma linha vazia por cima.
      if (!insert && !before) out.pop();
      out.push({ ...last, text: after });
    } else if (end.taskId) {
      if (after) out.push(parseLine(after));
    } else end.text += after;
  }

  const kept: string[] = [];
  const removed: string[] = [];
  for (let i = from.i; i <= to.i; i++) {
    if (isHidden(i)) kept.push(lines[i]);
    else if (isTask(i) && !(i === from.i && keepFirst) && !(i === to.i && keepLast)) removed.push(parseLine(lines[i]).taskId!);
  }
  const renamed: { id: string; from: string; to: string }[] = [];
  if (keepFirst && out[0].text.trim() && out[0].text !== first.text) renamed.push({ id: first.taskId!, from: first.text, to: out[0].text.trim() });
  if (keepLast && after.trim() && after !== last.text) renamed.push({ id: last.taskId!, from: last.text, to: after.trim() });

  return { lines: [...lines.slice(0, from.i), ...out.map(serialize), ...kept, ...lines.slice(to.i + 1)], caret, removed, renamed };
}
