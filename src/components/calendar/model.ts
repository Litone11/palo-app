import { NO_AREA } from '@/lib/areaFilter';
import { addDays, startOfDay } from '@/lib/dates';
import { areaOf } from '@/lib/folders';
import { byListOrder, isOverdue } from '@/lib/lists';
import { live, noteTitle, useStore } from '@/lib/store';
import type { Task } from '@/lib/types';

/**
 * O que aparece num dia do calendário. Uma tarefa com hora vai para a grelha
 * das horas; sem hora, fica em cima, com o dia todo. Os prazos (de tarefas,
 * notas e projetos) aparecem como bandeiras no dia em que acabam.
 */
export type Entry = {
  key: string;
  kind: 'task' | 'deadline';
  title: string;
  /** A tarefa, quando a entrada é uma (abre-se e arrasta-se). */
  task?: Task;
  /** Para onde ir, nos prazos de notas e projetos. */
  href?: string;
  /** Minutos desde a meia-noite, nas tarefas com hora. */
  minutes?: number;
  /** Quanto dura, em minutos, nas tarefas com hora. */
  span?: number;
  done: boolean;
  /** O prazo já passou e a tarefa não está feita: a única coisa a vermelho. */
  overdue: boolean;
  /** A tarefa também acaba neste dia. */
  due: boolean;
  /** A área de onde vem (a do projeto, se estiver num), ou `NO_AREA`. */
  area: string;
  /** A cor dessa área; sem área, nenhuma. */
  color?: string;
};

export type Day = { allDay: Entry[]; timed: Entry[] };

/** Uma tarefa com hora sem duração ocupa meia hora. */
export const DEFAULT_SPAN = 30;

export const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
const EMPTY: Day = { allDay: [], timed: [] };

/** A semana de segunda a domingo que contém o dia. */
export function weekOf(d: Date): Date[] {
  const start = addDays(startOfDay(d), -((d.getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

/**
 * Tudo o que está marcado, arrumado por dia. Lê-se com `day(d)`. Cada coisa
 * leva a área de onde vem e a cor dela; as das áreas em `hidden` ficam de fora.
 */
export function useCalendarDays(hidden?: ReadonlySet<string>) {
  const { tasks, notes, folders } = useStore();
  const now = new Date();
  const map = new Map<string, Day>();
  const at = (d: Date) => {
    const k = dayKey(d);
    let day = map.get(k);
    if (!day) map.set(k, (day = { allDay: [], timed: [] }));
    return day;
  };
  // A área (e a cor) de cada pasta, vista uma vez só.
  const areas = new Map<string, { area: string; color?: string }>();
  const areaFor = (folderId: string | null | undefined) => {
    if (!folderId) return { area: NO_AREA };
    let a = areas.get(folderId);
    if (!a) {
      const area = areaOf(folderId, folders);
      areas.set(folderId, (a = area ? { area: area.id, color: area.color_hex || undefined } : { area: NO_AREA }));
    }
    return a;
  };
  const shown = (a: { area: string }) => !hidden?.has(a.area);

  const liveTasks = tasks.filter((t) => !t.deleted_at);
  for (const t of liveTasks) {
    if (!t.when_date) continue;
    const a = areaFor(t.folder_id);
    if (!shown(a)) continue;
    const d = new Date(t.when_date);
    const due = !!t.deadline && dayKey(new Date(t.deadline)) === dayKey(d);
    const entry: Entry = { key: t.id, kind: 'task', title: t.title, task: t, done: t.is_completed, overdue: isOverdue(t, now), due, ...a };
    if (t.has_when_time) at(d).timed.push({ ...entry, minutes: d.getHours() * 60 + d.getMinutes(), span: t.duration ?? DEFAULT_SPAN });
    else at(d).allDay.push(entry);
  }
  for (const t of liveTasks) {
    if (!t.deadline) continue;
    const a = areaFor(t.folder_id);
    if (!shown(a)) continue;
    const d = new Date(t.deadline);
    // Já aparece nesse dia como tarefa, com a bandeira ao lado.
    if (t.when_date && dayKey(new Date(t.when_date)) === dayKey(d)) continue;
    at(d).allDay.push({ key: `due:${t.id}`, kind: 'deadline', title: t.title, task: t, done: t.is_completed, overdue: isOverdue(t, now), due: true, ...a });
  }
  for (const n of live(notes)) {
    if (!n.deadline) continue;
    const a = areaFor(n.folder_id);
    if (!shown(a)) continue;
    at(new Date(n.deadline)).allDay.push({ key: `note:${n.id}`, kind: 'deadline', title: noteTitle(n), href: `/note/${n.id}`, done: false, overdue: false, due: true, ...a });
  }
  for (const f of live(folders)) {
    if (!f.deadline) continue;
    const a = areaFor(f.id);
    if (!shown(a)) continue;
    at(new Date(f.deadline)).allDay.push({ key: `folder:${f.id}`, kind: 'deadline', title: f.name || 'Sem nome', href: `/folder/${f.id}`, done: !!f.completed_at, overdue: false, due: true, ...a });
  }

  // Por fazer primeiro; os prazos no fim de cada dia; com hora, pela hora.
  for (const day of map.values()) {
    day.allDay.sort((a, b) => Number(a.done) - Number(b.done) || Number(a.kind === 'deadline') - Number(b.kind === 'deadline') || (a.task && b.task ? byListOrder(a.task, b.task) : 0));
    day.timed.sort((a, b) => a.minutes! - b.minutes! || a.title.localeCompare(b.title));
  }
  return (d: Date) => map.get(dayKey(d)) ?? EMPTY;
}

/** "1h30", "45 min". */
export function lasting(minutes: number) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h ? `${h}h${m ? String(m).padStart(2, '0') : ''}` : `${m} min`;
}

/** "09:30". */
export const clock = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

/** A data de uma tarefa num dia, com ou sem hora. */
export const whenAt = (day: Date, minutes: number | null) =>
  minutes === null
    ? { when_date: startOfDay(day).toISOString(), has_when_time: false, when_bucket: null }
    : { when_date: new Date(day.getFullYear(), day.getMonth(), day.getDate(), Math.floor(minutes / 60), minutes % 60).toISOString(), has_when_time: true, when_bucket: null };

/** Lê "10", "10:30", "1030", "10h30" ou "10.30" como minutos desde a meia-noite. */
export function parseClock(text: string): number | null {
  const m = text.trim().toLowerCase().match(/^(\d{1,2})(?:[:h.\s]?(\d{2}))?h?$/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = m[2] ? Number(m[2]) : 0;
  if (h > 23 || min > 59) return null;
  return h * 60 + min;
}

/**
 * As tarefas com hora que se tocam ficam lado a lado, como num calendário:
 * cada uma recebe a sua coluna dentro do grupo e o número de colunas dele.
 */
export function layoutTimed(entries: Entry[]): Map<string, { col: number; cols: number }> {
  const out = new Map<string, { col: number; cols: number }>();
  let group: { e: Entry; col: number }[] = [];
  let groupEnd = -1;
  const flush = () => {
    const cols = Math.max(1, ...group.map((g) => g.col + 1));
    for (const g of group) out.set(g.e.key, { col: g.col, cols });
    group = [];
  };
  for (const e of entries) {
    const start = e.minutes!;
    if (start >= groupEnd) flush();
    const ends: number[] = [];
    for (const g of group) ends[g.col] = Math.max(ends[g.col] ?? -1, g.e.minutes! + Math.max(g.e.span ?? DEFAULT_SPAN, 20));
    let col = 0;
    while (ends[col] !== undefined && ends[col] > start) col++;
    group.push({ e, col });
    groupEnd = Math.max(groupEnd, start + Math.max(e.span ?? DEFAULT_SPAN, 20));
  }
  flush();
  return out;
}

/** Quantos dias vão de `a` a `b` (negativo se `b` vem antes). */
export const daysBetween = (a: Date, b: Date) => Math.round((startOfDay(b).getTime() - startOfDay(a).getTime()) / 86_400_000);
