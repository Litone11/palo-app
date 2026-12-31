import { addDays, daysFrom, monthLong, startOfDay } from '../lib/dates';
import { parseQuickAdd, type Mark, type MarkKind } from '../lib/quickAdd';
import type { ChecklistItem, Folder, Priority, Recurrence, Task } from '../lib/types';

/**
 * A tarefa enquanto está no cartão, seja nova ou já existente. O dia e a hora
 * andam separados e em texto ("2026-12-15", "18:30"; vazio é "sem"), porque se
 * escolhem um de cada vez.
 */
export type Step = { id?: string; title: string; done: boolean };
export type Draft = {
  title: string;
  notes: string;
  day: string;
  hour: string;
  priority: Priority;
  repeat: Recurrence['kind'] | '';
  folder: string | null;
  steps: Step[];
  done: boolean;
};
type Field = keyof Draft;

export const blank: Draft = { title: '', notes: '', day: '', hour: '', priority: 4, repeat: '', folder: null, steps: [], done: false };

const two = (n: number) => String(n).padStart(2, '0');
export const dayKey = (d: Date) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
export const dayDate = (key: string) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
};
export const today = (now = new Date()) => dayKey(now);
const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

const weekdays = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];

/** "terça, 15 de dezembro" */
export const longDay = (key: string) => {
  const d = dayDate(key);
  return `${weekdays[d.getDay()]}, ${d.getDate()} de ${monthLong[d.getMonth()]}`;
};

/** "Hoje", "Amanhã", "qui 17", "28 dez" — e o ano, quando está longe. */
export function shortDay(key: string, now = new Date()): string {
  const d = dayDate(key);
  const away = daysFrom(d.toISOString(), now);
  if (away === 0) return 'Hoje';
  if (away === 1) return 'Amanhã';
  if (away === -1) return 'Ontem';
  if (away > 1 && away < 7) return `${weekdays[d.getDay()].slice(0, 3)} ${d.getDate()}`;
  return `${d.getDate()} ${monthLong[d.getMonth()].slice(0, 3)}${Math.abs(away) > 330 ? ` ${d.getFullYear()}` : ''}`;
}

const kindOf: Record<MarkKind, Field> = { day: 'day', hour: 'hour', priority: 'priority', folder: 'folder', recurrence: 'repeat' };

/** O que se percebe do que se escreveu: o dia, a hora, a prioridade, a repetição e o projeto. */
export function readText(text: string, folders: Folder[], now = new Date()): { title: string; marks: Mark[]; got: Partial<Draft> } {
  const parsed = parseQuickAdd(text, folders, now);
  const said = new Set(parsed.marks.flatMap((m) => m.kinds));
  const got: Partial<Draft> = {};
  const at = parsed.when_date ? new Date(parsed.when_date) : null;
  if (at && said.has('day')) got.day = dayKey(at);
  if (at && said.has('hour')) got.hour = `${two(at.getHours())}:${two(at.getMinutes())}`;
  if (said.has('priority')) got.priority = parsed.priority;
  if (said.has('folder')) got.folder = parsed.folder_id;
  if (said.has('recurrence')) got.repeat = parsed.recurrence!.kind;
  return { title: cap(parsed.title), marks: parsed.marks, got };
}

/** Uma hora ou uma repetição precisam de um dia: sem ele, é hoje. */
const settle = (d: Draft, now: Date): Draft => ((d.hour || d.repeat) && !d.day ? { ...d, day: today(now) } : d);

/** A tarefa nova: o que o sítio já sabe, o que se escolheu nos botões e o que se escreveu, por esta ordem. */
export function compose(where: Partial<Draft>, pick: Partial<Draft>, text: string, folders: Folder[], now = new Date()): Draft {
  const { title, got } = readText(text, folders, now);
  return settle({ ...blank, ...where, ...pick, ...got, title }, now);
}

/** Mudar uma tarefa que já existe. Sem dia, também não há hora nem repetição. */
export const change = (d: Draft, patch: Partial<Draft>, now = new Date()): Draft => settle({ ...d, ...clean(patch) }, now);
export const clean = (patch: Partial<Draft>): Partial<Draft> => (patch.day === '' ? { ...patch, hour: '', repeat: '' } : patch);

/** Escolher nos botões ganha ao que está escrito: tira do texto as palavras que diziam outra coisa. */
export function dropMarks(text: string, patch: Partial<Draft>, folders: Folder[], now = new Date()): string {
  const gone = parseQuickAdd(text, folders, now).marks.filter((m) => m.kinds.some((k) => kindOf[k] in patch));
  if (!gone.length) return text;
  let out = text;
  for (const m of [...gone].reverse()) out = out.slice(0, m.start) + out.slice(m.end);
  return out.replace(/\s+/g, ' ').trimStart();
}

export function fromTask(task: Task, items: ChecklistItem[]): Draft {
  const at = task.when_date ? new Date(task.when_date) : null;
  return {
    title: task.title,
    notes: task.notes,
    day: at ? dayKey(at) : '',
    hour: at && task.has_when_time ? `${two(at.getHours())}:${two(at.getMinutes())}` : '',
    priority: task.priority,
    repeat: task.recurrence?.kind ?? '',
    folder: task.folder_id,
    steps: items
      .filter((i) => i.task_id === task.id)
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((i) => ({ id: i.id, title: i.title, done: i.is_done })),
    done: task.is_completed,
  };
}

function whenDate(d: Draft): string | null {
  if (!d.day) return null;
  const at = dayDate(d.day);
  if (d.hour) at.setHours(...(d.hour.split(':').map(Number) as [number, number]));
  return at.toISOString();
}

/** A regra completa: "todas as semanas" é no dia da semana da tarefa. */
function rule(d: Draft): Recurrence | null {
  if (!d.repeat || !d.day) return null;
  const at = dayDate(d.day);
  if (d.repeat === 'weekly') return { kind: 'weekly', weekday: at.getDay() + 1 };
  if (d.repeat === 'monthly') return { kind: 'monthly', day: at.getDate() };
  return { kind: d.repeat };
}

/** Os campos de uma tarefa nova. */
export const newFields = (d: Draft): Partial<Task> => ({
  title: d.title,
  notes: d.notes.trim(),
  when_date: whenDate(d),
  has_when_time: !!d.hour,
  priority: d.priority,
  recurrence: rule(d),
  folder_id: d.folder,
});

/**
 * Só o que mudou entre `was` e `now`: o resto pode ter mudado entretanto
 * noutro aparelho, e não se escreve por cima.
 */
export function changedFields(was: Draft, now: Draft): Partial<Task> {
  const out: Partial<Task> = {};
  if (now.title.trim() && now.title.trim() !== was.title) out.title = now.title.trim();
  if (now.notes.trim() !== was.notes.trim()) out.notes = now.notes.trim();
  if (now.day !== was.day || now.hour !== was.hour) Object.assign(out, { when_date: whenDate(now), has_when_time: !!now.hour, when_bucket: null });
  if (now.priority !== was.priority) out.priority = now.priority;
  if (now.repeat !== was.repeat || (now.repeat && now.day !== was.day)) out.recurrence = rule(now);
  if (now.folder !== was.folder) Object.assign(out, { folder_id: now.folder, heading_id: null });
  return out;
}

export function changedSteps(was: Step[], now: Step[]): { added: Step[]; changed: (Step & { id: string })[]; removed: string[] } {
  const kept = now.filter((s) => s.title.trim());
  const before = new Map(was.map((s) => [s.id, s]));
  const ids = new Set(kept.map((s) => s.id));
  return {
    added: kept.filter((s) => !s.id),
    changed: kept.filter((s): s is Step & { id: string } => {
      const old = s.id ? before.get(s.id) : undefined;
      return !!old && (old.title !== s.title.trim() || old.done !== s.done);
    }),
    removed: was.flatMap((s) => (s.id && !ids.has(s.id) ? [s.id] : [])),
  };
}

/** Para onde foi uma tarefa que já não se vê neste ecrã. Nas listas, o que interessa é o projeto (`place`). */
export function wentTo(d: Draft, place = '', now = new Date()): string {
  const name = d.title.trim();
  if (d.folder && place) return `${name} ficou em ${place}.`;
  if (!d.day) return d.folder ? `${name} ficou sem dia.` : `${name} ficou na Entrada.`;
  const key = today(now);
  const day = d.day === key ? 'hoje' : d.day === dayKey(addDays(startOfDay(now), 1)) ? 'amanhã' : longDay(d.day);
  return `${name} ficou para ${day}${d.hour ? ` às ${d.hour}` : ''}.`;
}

/** As rodas da hora. Uma hora já marcada fora dos cinco em cinco minutos também aparece. */
export function wheels(hour: string): { h: string; m: string; hours: string[]; minutes: string[] } {
  const [h, m] = (hour || '10:00').split(':');
  const minutes = Array.from({ length: 12 }, (_, i) => two(i * 5));
  if (!minutes.includes(m)) minutes.push(m);
  return { h, m, hours: Array.from({ length: 24 }, (_, i) => two(i)), minutes: minutes.sort() };
}
