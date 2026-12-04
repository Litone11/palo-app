import type { Recurrence, Task } from './types';

const DAY = 24 * 60 * 60 * 1000;

export const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
export const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, d.getHours(), d.getMinutes());
export const sameDay = (a: Date, b: Date) => startOfDay(a).getTime() === startOfDay(b).getTime();
export const isWeekend = (d: Date) => d.getDay() === 0 || d.getDay() === 6;

/**
 * A ocorrência a seguir a `reference`, preservando a hora. É o mesmo motor
 * da app Swift (`RecurrenceEngine`): o dia 31 em meses curtos cai no último.
 */
export function nextOccurrence(reference: Date, rule: Recurrence): Date {
  switch (rule.kind) {
    case 'daily':
      return addDays(reference, 1);
    case 'weekdays': {
      let next = addDays(reference, 1);
      while (isWeekend(next)) next = addDays(next, 1);
      return next;
    }
    case 'weekly': {
      // `weekday` vem na convenção 1 = domingo; `getDay` usa 0 = domingo.
      const target = (rule.weekday - 1 + 7) % 7;
      let delta = (target - reference.getDay() + 7) % 7;
      if (delta === 0) delta = 7;
      return addDays(reference, delta);
    }
    case 'monthly': {
      for (let i = 0; i <= 13; i++) {
        const y = reference.getFullYear();
        const m = reference.getMonth() + i;
        const daysInMonth = new Date(y, m + 1, 0).getDate();
        const candidate = new Date(y, m, Math.min(rule.day, daysInMonth), reference.getHours(), reference.getMinutes());
        if (candidate > reference) return candidate;
      }
      return new Date(reference.getFullYear(), reference.getMonth() + 1, reference.getDate());
    }
  }
}

export type SmartList = 'today' | 'upcoming' | 'overdue' | 'noDate';

export const smartListName: Record<SmartList, string> = {
  today: 'Hoje',
  upcoming: 'Próximos 7 dias',
  overdue: 'Atrasadas',
  noDate: 'Sem data',
};

/** As listas inteligentes da app Swift. "Hoje" inclui as atrasadas, de propósito. */
export function inSmartList(task: Task, list: SmartList, now = new Date()): boolean {
  if (task.deleted_at || task.is_completed || task.parent_id) return false;
  const today = startOfDay(now).getTime();
  const due = task.due_date ? new Date(task.due_date).getTime() : Infinity;
  switch (list) {
    case 'today':
      return due < today + DAY;
    case 'upcoming':
      return due >= today && due < today + 7 * DAY;
    case 'overdue':
      return due < today;
    case 'noDate':
      return task.due_date === null;
  }
}

export function isOverdue(task: Task, now = new Date()): boolean {
  if (!task.due_date || task.is_completed) return false;
  const due = new Date(task.due_date);
  return task.has_due_time ? due < now : due < startOfDay(now);
}

const weekdayShort = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const monthShort = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
export const monthLong = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export const weekdayLetters = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D'];

const time = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

/** "Hoje", "Amanhã", "seg 8 dez" — com a hora quando a tarefa a tem. */
export function formatDue(iso: string, hasTime: boolean, now = new Date()): string {
  const d = new Date(iso);
  const diff = Math.round((startOfDay(d).getTime() - startOfDay(now).getTime()) / DAY);
  let label: string;
  if (diff === 0) label = 'Hoje';
  else if (diff === 1) label = 'Amanhã';
  else if (diff === -1) label = 'Ontem';
  else label = `${weekdayShort[d.getDay()]} ${d.getDate()} ${monthShort[d.getMonth()]}`;
  return hasTime ? `${label}, ${time(d)}` : label;
}

export const formatShortDate = (iso: string) => {
  const d = new Date(iso);
  return `${d.getDate()} ${monthShort[d.getMonth()]}`;
};

export function relativeAge(iso: string, now = new Date()): string {
  const mins = Math.round((now.getTime() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return 'agora';
  if (mins < 60) return `há ${mins} min`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `há ${hours} h`;
  const days = Math.round(hours / 24);
  if (days < 30) return `há ${days} d`;
  return formatShortDate(iso);
}

/** A grelha de um mês, de segunda a domingo, com os dias dos meses vizinhos. */
export function monthGrid(year: number, month: number): Date[] {
  const first = new Date(year, month, 1);
  const offset = (first.getDay() + 6) % 7;
  const start = new Date(year, month, 1 - offset);
  const days = Math.ceil((offset + new Date(year, month + 1, 0).getDate()) / 7) * 7;
  return Array.from({ length: days }, (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i));
}
