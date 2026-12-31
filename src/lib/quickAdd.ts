import { addDays, startOfDay } from './dates';
import type { Folder, Priority, Recurrence } from './types';

/** O que um pedaço do texto quer dizer. */
export type MarkKind = 'day' | 'hour' | 'priority' | 'folder' | 'recurrence';
/** Um pedaço do texto que foi percebido, e onde está (para o realçar ou tirar). */
export type Mark = { start: number; end: number; kinds: MarkKind[] };

export type ParsedTask = {
  title: string;
  when_date: string | null;
  has_when_time: boolean;
  priority: Priority;
  folder_id: string | null;
  recurrence: Recurrence | null;
  marks: Mark[];
};

const weekdays: Record<string, number> = {
  domingo: 0, segunda: 1, terça: 2, terca: 2, quarta: 3, quinta: 4, sexta: 5, sábado: 6, sabado: 6,
};

const strip = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/**
 * Linguagem natural do quick-add, como no ⌘K da app Swift:
 * "ligar ao banco amanhã 15h p1 #casa" → título, quando, hora, prioridade, pasta.
 */
export function parseQuickAdd(input: string, folders: Folder[], now = new Date()): ParsedTask {
  // Um espaço de cada lado; o que se percebe passa a espaços, para o resto não mudar de sítio.
  let text = ` ${input} `;
  const marks: Mark[] = [];
  let date: Date | null = null;
  let hasTime = false;
  let priority: Priority = 4;
  let folderId: string | null = null;
  let recurrence: Recurrence | null = null;

  const cut = (m: RegExpMatchArray, kinds: MarkKind[]) => {
    const at = m.index!;
    marks.push({ start: at, end: at + m[0].length - 1, kinds });
    text = text.slice(0, at) + ' '.repeat(m[0].length) + text.slice(at + m[0].length);
  };
  const take = (re: RegExp, kind: MarkKind, fn: (m: RegExpMatchArray) => MarkKind[] | void) => {
    const m = text.match(re);
    if (m) cut(m, fn(m) ?? [kind]);
  };

  take(/\s[pP]([1-4])(?=\s)/, 'priority', (m) => {
    priority = Number(m[1]) as Priority;
  });

  // Só sai do título se for mesmo uma pasta: "#2" num título é texto.
  const tag = text.match(/\s#(\S+)(?=\s)/);
  if (tag) {
    const wanted = strip(tag[1]);
    const match =
      folders.find((f) => strip(f.name).replace(/\s+/g, '') === wanted) ??
      folders.find((f) => strip(f.name).startsWith(wanted));
    if (match) {
      folderId = match.id;
      cut(tag, ['folder']);
    }
  }

  take(/\s(todos os dias|diariamente)(?=\s)/i, 'recurrence', () => {
    recurrence = { kind: 'daily' };
  });
  take(/\s(dias úteis|dias uteis)(?=\s)/i, 'recurrence', () => {
    recurrence = { kind: 'weekdays' };
  });

  const today = startOfDay(now);
  const on = (d: Date) => () => {
    date = d;
  };
  take(/\s(hoje)(?=\s)/i, 'day', on(today));
  take(/\s(depois de amanhã|depois de amanha)(?=\s)/i, 'day', on(addDays(today, 2)));
  take(/\s(amanhã|amanha)(?=\s)/i, 'day', on(addDays(today, 1)));
  take(/\s(próxima semana|proxima semana)(?=\s)/i, 'day', on(addDays(today, ((8 - today.getDay()) % 7) || 7)));
  take(/\s(?:todas as |toda a )?(segunda|terça|terca|quarta|quinta|sexta|sábado|sabado|domingo)(?:-feira)?s?(?=\s)/i, 'day', (m) => {
    const target = weekdays[m[1].toLowerCase()];
    if (/todas|toda/i.test(m[0])) recurrence = { kind: 'weekly', weekday: target + 1 };
    let delta = (target - today.getDay() + 7) % 7;
    if (delta === 0) delta = 7;
    date = addDays(today, delta);
    return recurrence?.kind === 'weekly' ? ['day', 'recurrence'] : ['day'];
  });
  take(/\s(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?(?=\s)/, 'day', (m) => {
    const year = m[3] ? (m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3])) : today.getFullYear();
    let d = new Date(year, Number(m[2]) - 1, Number(m[1]));
    if (!m[3] && d < today) d = new Date(year + 1, d.getMonth(), d.getDate());
    date = d;
  });
  take(/\s(?:às |as )?(\d{1,2})(?:h|:)(\d{2})?(?=\s)/i, 'hour', (m) => {
    const base = date ?? today;
    date = new Date(base.getFullYear(), base.getMonth(), base.getDate(), Number(m[1]), Number(m[2] ?? 0));
    hasTime = true;
  });

  return {
    title: text.replace(/\s+/g, ' ').trim(),
    when_date: date ? (date as Date).toISOString() : null,
    has_when_time: hasTime,
    priority,
    folder_id: folderId,
    recurrence,
    marks: marks.sort((a, b) => a.start - b.start),
  };
}
