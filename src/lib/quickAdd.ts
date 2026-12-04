import { addDays, startOfDay } from './dates';
import type { Folder, Priority, Recurrence, WhenBucket } from './types';

export type ParsedTask = {
  title: string;
  when_date: string | null;
  has_when_time: boolean;
  when_bucket: WhenBucket | null;
  priority: Priority;
  folder_id: string | null;
  recurrence: Recurrence | null;
};

const weekdays: Record<string, number> = {
  domingo: 0, segunda: 1, terça: 2, terca: 2, quarta: 3, quinta: 4, sexta: 5, sábado: 6, sabado: 6,
};

const strip = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/**
 * Linguagem natural do quick-add, como no ⌘K da app Swift:
 * "ligar ao banco amanhã 15h p1 #casa" → título, quando, hora, prioridade, pasta.
 * Também percebe "esta noite" e "algum dia".
 */
export function parseQuickAdd(input: string, folders: Folder[], now = new Date()): ParsedTask {
  let text = ` ${input.trim()} `;
  let date: Date | null = null;
  let hasTime = false;
  let priority: Priority = 4;
  let folderId: string | null = null;
  let recurrence: Recurrence | null = null;
  let bucket: WhenBucket | null = null;

  const take = (re: RegExp, fn: (m: RegExpMatchArray) => void) => {
    const m = text.match(re);
    if (m) {
      fn(m);
      text = text.replace(m[0], ' ');
    }
  };

  take(/\s[pP]([1-4])(?=\s)/, (m) => (priority = Number(m[1]) as Priority));

  // Só sai do título se for mesmo uma pasta: "#2" num título é texto.
  const tag = text.match(/\s#(\S+)(?=\s)/);
  if (tag) {
    const wanted = strip(tag[1]);
    const match =
      folders.find((f) => strip(f.name).replace(/\s+/g, '') === wanted) ??
      folders.find((f) => strip(f.name).startsWith(wanted));
    if (match) {
      folderId = match.id;
      text = text.replace(tag[0], ' ');
    }
  }

  take(/\s(todos os dias|diariamente)(?=\s)/i, () => (recurrence = { kind: 'daily' }));
  take(/\s(dias úteis|dias uteis)(?=\s)/i, () => (recurrence = { kind: 'weekdays' }));

  const today = startOfDay(now);
  take(/\s(algum dia|um dia destes)(?=\s)/i, () => (bucket = 'someday'));
  take(/\s(esta noite|hoje à noite|hoje a noite|logo à noite)(?=\s)/i, () => {
    date = today;
    bucket = 'evening';
  });
  take(/\s(hoje)(?=\s)/i, () => (date = today));
  take(/\s(depois de amanhã|depois de amanha)(?=\s)/i, () => (date = addDays(today, 2)));
  take(/\s(amanhã|amanha)(?=\s)/i, () => (date = addDays(today, 1)));
  take(/\s(próxima semana|proxima semana)(?=\s)/i, () => (date = addDays(today, ((8 - today.getDay()) % 7) || 7)));
  take(/\s(?:todas as |toda a )?(segunda|terça|terca|quarta|quinta|sexta|sábado|sabado|domingo)(?:-feira)?s?(?=\s)/i, (m) => {
    const target = weekdays[m[1].toLowerCase()];
    if (/todas|toda/i.test(m[0])) recurrence = { kind: 'weekly', weekday: target + 1 };
    let delta = (target - today.getDay() + 7) % 7;
    if (delta === 0) delta = 7;
    date = addDays(today, delta);
  });
  take(/\s(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?(?=\s)/, (m) => {
    const year = m[3] ? (m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3])) : today.getFullYear();
    let d = new Date(year, Number(m[2]) - 1, Number(m[1]));
    if (!m[3] && d < today) d = new Date(year + 1, d.getMonth(), d.getDate());
    date = d;
  });
  take(/\s(?:às |as )?(\d{1,2})(?:h|:)(\d{2})?(?=\s)/i, (m) => {
    const base = date ?? today;
    date = new Date(base.getFullYear(), base.getMonth(), base.getDate(), Number(m[1]), Number(m[2] ?? 0));
    hasTime = true;
  });

  return {
    title: text.replace(/\s+/g, ' ').trim(),
    when_date: bucket === 'someday' ? null : date ? (date as Date).toISOString() : null,
    has_when_time: hasTime,
    when_bucket: bucket,
    priority,
    folder_id: folderId,
    recurrence,
  };
}
