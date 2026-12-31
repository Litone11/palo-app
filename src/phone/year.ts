import { addDays, monthLong, startOfDay } from '../lib/dates';
import { dayDate, dayKey } from './draft';

/**
 * O ano que vem aí, em pedaços cada vez maiores: sete dias um a um, três
 * semanas, o resto desse mês, os meses, e no fim o ano seguinte. O tamanho do
 * texto diz o mesmo que o tamanho do pedaço.
 */
export type Stretch = {
  key: string;
  from: string;
  to: string;
  big: string;
  small: string;
  size: number;
  kind: 'day' | 'week' | 'month' | 'after';
};

const weekdays = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const short = (month: number) => monthLong[month].slice(0, 3);
/** Depois do último ano com nome não fica nada de fora. */
const END = '9999-12-31';

/** `busy` diz se há alguma coisa marcada entre dois dias: os meses vazios seguidos juntam-se num só. */
export function stretches(todayKey: string, busy: (from: string, to: string) => boolean): Stretch[] {
  const now = dayDate(todayKey);
  const out: Stretch[] = [];
  const add = (kind: Stretch['kind'], from: Date, to: Date | null, big: string, small: string, size: number) => {
    const key = dayKey(from);
    out.push({ key, from: key, to: to ? dayKey(to) : END, big, small, size, kind });
  };

  for (let i = 1; i <= 7; i++) {
    const d = addDays(now, i);
    add('day', d, d, String(d.getDate()), i === 1 ? 'amanhã' : weekdays[d.getDay()], 28);
  }
  const range = (from: Date, to: Date) => {
    const months = from.getMonth() === to.getMonth() ? short(from.getMonth()) : `${short(from.getMonth())}–${short(to.getMonth())}`;
    add('week', from, to, from.getDate() === to.getDate() ? String(from.getDate()) : `${from.getDate()}–${to.getDate()}`, months, 19);
  };
  for (let w = 0; w < 3; w++) range(addDays(now, 8 + w * 7), addDays(now, 14 + w * 7));
  const rest = addDays(now, 29);
  let month = new Date(rest.getFullYear(), rest.getMonth(), 1);
  if (rest.getDate() > 1) {
    month = new Date(rest.getFullYear(), rest.getMonth() + 1, 1);
    range(rest, addDays(month, -1));
  }

  // Os meses vão até ao fim do ano em que calha daqui a um ano.
  const last = new Date(now.getFullYear(), now.getMonth() + 11, 1).getFullYear();
  let named = now.getFullYear();
  for (; month.getFullYear() <= last; month = new Date(month.getFullYear(), month.getMonth() + 1, 1)) {
    const to = new Date(month.getFullYear(), month.getMonth() + 1, 0);
    const a = out[out.length - 1];
    const name = short(month.getMonth());
    if (a.kind === 'month' && month.getMonth() > 0 && !busy(a.from, a.to) && !busy(dayKey(month), dayKey(to))) {
      Object.assign(a, { to: dayKey(to), big: `${a.big.split('–')[0]}–${name}`, size: 17 });
      continue;
    }
    add('month', month, to, name, month.getFullYear() === named ? '' : String(month.getFullYear()), 22);
    named = month.getFullYear();
  }
  add('after', new Date(last + 1, 0, 1), null, String(last + 1), '', 22);
  return out;
}

/** O que se diz à direita de uma tarefa: quanto mais longe, menos ao certo. */
export function placeIn(s: Stretch, key: string): string {
  const d = dayDate(key);
  if (s.kind === 'week') return `${weekdays[d.getDay()].slice(0, 3)} ${d.getDate()}`;
  if (s.kind === 'month') return s.big.includes('–') ? `${d.getDate()} ${short(d.getMonth())}` : `dia ${d.getDate()}`;
  if (s.kind === 'after') return d.getFullYear() === Number(s.big) ? monthLong[d.getMonth()] : `${short(d.getMonth())} ${d.getFullYear()}`;
  return '';
}

export const monday = (d: Date) => addDays(startOfDay(d), -((d.getDay() + 6) % 7));

/** "14 a 20 de dezembro", ou "28 dez a 3 jan". */
export function weekName(day: Date): string {
  const a = monday(day);
  const b = addDays(a, 6);
  if (a.getMonth() === b.getMonth()) return `${a.getDate()} a ${b.getDate()} de ${monthLong[a.getMonth()]}`;
  return `${a.getDate()} ${short(a.getMonth())} a ${b.getDate()} ${short(b.getMonth())}`;
}

export const sameMonth = (a: Date, b: Date) => a.getMonth() === b.getMonth() && a.getFullYear() === b.getFullYear();
export const sameWeek = (a: Date, b: Date) => dayKey(monday(a)) === dayKey(monday(b));

/** Andar para trás ou para a frente: a semana escolhe a segunda, o mês o dia 1; onde está hoje, escolhe hoje. */
export function move(day: Date, by: number, unit: 'week' | 'month', now: Date): Date {
  const to = unit === 'month' ? new Date(day.getFullYear(), day.getMonth() + by, 1) : addDays(monday(day), by * 7);
  return (unit === 'month' ? sameMonth(to, now) : sameWeek(to, now)) ? now : to;
}
