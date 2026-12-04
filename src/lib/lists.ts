import { addDays, daysFrom, startOfDay } from './dates';
import type { Task } from './types';

/**
 * As listas do sistema. Uma tarefa está em várias ao mesmo tempo de propósito:
 * "Qualquer altura" inclui o que é para hoje, porque é tudo o que se pode
 * fazer agora; "Hoje" é só o que se decidiu fazer hoje.
 */
export type SystemList = 'inbox' | 'today' | 'upcoming' | 'anytime' | 'someday' | 'logbook';

export const listName: Record<SystemList, string> = {
  inbox: 'Entrada',
  today: 'Hoje',
  upcoming: 'Em breve',
  anytime: 'Qualquer altura',
  someday: 'Algum dia',
  logbook: 'Registo',
};

export const listPath: Record<SystemList, string> = {
  inbox: '/inbox',
  today: '/today',
  upcoming: '/upcoming',
  anytime: '/anytime',
  someday: '/someday',
  logbook: '/logbook',
};

const open = (t: Task) => !t.deleted_at && !t.is_completed;
const dayStart = (now: Date) => startOfDay(now).getTime();
const onOrBefore = (iso: string | null, now: Date) => !!iso && startOfDay(new Date(iso)).getTime() <= dayStart(now);

/** Ainda ninguém decidiu nada: sem pasta, sem data, sem "algum dia". */
export const isInbox = (t: Task) => open(t) && !t.folder_id && !t.when_date && t.when_bucket !== 'someday';

/** Marcada para hoje (ou um dia que já passou), ou com o prazo a chegar hoje. */
export const isToday = (t: Task, now = new Date()) =>
  open(t) && t.when_bucket !== 'someday' && (onOrBefore(t.when_date, now) || onOrBefore(t.deadline, now));

export const isEvening = (t: Task, now = new Date()) => isToday(t, now) && t.when_bucket === 'evening';

/** Com "quando" num dia que ainda não chegou. */
export const isUpcoming = (t: Task, now = new Date()) =>
  open(t) && !isToday(t, now) && !!t.when_date && startOfDay(new Date(t.when_date)).getTime() > dayStart(now);

export const isAnytime = (t: Task, now = new Date()) =>
  open(t) && t.when_bucket !== 'someday' && !isInbox(t) && !isUpcoming(t, now);

export const isSomeday = (t: Task) => open(t) && t.when_bucket === 'someday';

export const isLogbook = (t: Task) => !t.deleted_at && t.is_completed;

export function inList(t: Task, list: SystemList, now = new Date()): boolean {
  switch (list) {
    case 'inbox': return isInbox(t);
    case 'today': return isToday(t, now);
    case 'upcoming': return isUpcoming(t, now);
    case 'anytime': return isAnytime(t, now);
    case 'someday': return isSomeday(t);
    case 'logbook': return isLogbook(t);
  }
}

/** O prazo já passou. */
export const isOverdue = (t: Task, now = new Date()) => open(t) && !!t.deadline && daysFrom(t.deadline, now) < 0;

/** "Hoje", "faltam 3 dias", "há 2 dias" — o prazo dito como se diz. */
export function deadlineLabel(iso: string, now = new Date()): string {
  const d = daysFrom(iso, now);
  if (d === 0) return 'Prazo hoje';
  if (d === 1) return 'Prazo amanhã';
  if (d > 1) return `Faltam ${d} dias`;
  if (d === -1) return 'Prazo ontem';
  return `Prazo há ${-d} dias`;
}

/** Valores para pôr uma tarefa em "Hoje", "Esta noite", "Amanhã" ou "Algum dia". */
export const when = {
  today: () => ({ when_date: startOfDay(new Date()).toISOString(), when_bucket: null, has_when_time: false }),
  evening: () => ({ when_date: startOfDay(new Date()).toISOString(), when_bucket: 'evening' as const, has_when_time: false }),
  tomorrow: () => ({ when_date: addDays(startOfDay(new Date()), 1).toISOString(), when_bucket: null, has_when_time: false }),
  someday: () => ({ when_date: null, when_bucket: 'someday' as const, has_when_time: false }),
  clear: () => ({ when_date: null, when_bucket: null, has_when_time: false }),
  on: (d: Date) => ({ when_date: startOfDay(d).toISOString(), when_bucket: null, has_when_time: false }),
};

/** Ordem dentro de uma lista: a ordem manual primeiro, depois a data, depois a criação. */
export const byListOrder = (a: Task, b: Task) =>
  a.sort_order - b.sort_order ||
  (a.when_date ?? '9999').localeCompare(b.when_date ?? '9999') ||
  a.priority - b.priority ||
  a.created_at.localeCompare(b.created_at);
