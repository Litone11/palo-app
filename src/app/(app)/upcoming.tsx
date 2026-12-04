import { router, useLocalSearchParams } from 'expo-router';

import { MonthView } from '@/components/MonthView';
import { useCapture } from '@/components/Shell';
import { groupBy, TaskSection, useSticky } from '@/components/TaskList';
import { QuickAdd } from '@/components/tasks';
import { addDays, daysFrom, monthLong, startOfDay } from '@/lib/dates';
import { byListOrder, isUpcoming, listName, when } from '@/lib/lists';
import { useStore } from '@/lib/store';
import { useColors } from '@/theme/theme';
import { Empty, Page, Segmented, TitleIcon, useIsWide } from '@/ui';

const weekdays = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const capital = (s: string) => s[0].toUpperCase() + s.slice(1);

/**
 * Os dias que aí vêm. A próxima semana dia a dia, que é o que se planeia;
 * o que está mais longe junta-se por mês.
 */
function bucket(iso: string, now: Date): string {
  const d = new Date(iso);
  const diff = daysFrom(iso, now);
  if (diff === 1) return 'Amanhã';
  if (diff < 7) return `${weekdays[d.getDay()]} · ${d.getDate()}`;
  const label = capital(monthLong[d.getMonth()]);
  return d.getFullYear() === now.getFullYear() ? label : `${label} ${d.getFullYear()}`;
}

/** Os próximos dias em lista, ou o mês inteiro. A escolha fica no endereço, e voltar atrás mantém-na. */
export default function Upcoming() {
  const c = useColors();
  const wide = useIsWide();
  const { view } = useLocalSearchParams<{ view?: string }>();
  const month = view === 'month';
  return (
    <Page
      title={listName.upcoming}
      icon={<TitleIcon name="calendar" tint={c.danger} />}
      width={month && wide ? 1040 : undefined}
      actions={
        <Segmented
          value={month ? 'month' : 'list'}
          options={[{ value: 'list', label: 'Lista' }, { value: 'month', label: 'Mês' }]}
          onChange={(v) => router.setParams({ view: v === 'month' ? 'month' : undefined })}
        />
      }>
      {month ? <MonthView /> : <UpcomingList />}
    </Page>
  );
}

function UpcomingList() {
  const wide = useIsWide();
  const { tasks } = useStore();
  const now = new Date();
  useCapture(when.tomorrow());

  const shown = useSticky(tasks.filter((t) => isUpcoming(t, now))).sort(
    (a, b) => (a.when_date ?? '').localeCompare(b.when_date ?? '') || byListOrder(a, b),
  );
  // Uma tarefa aberta que perdeu a data fica onde estava, num grupo à parte.
  const groups = groupBy(shown, (t) => (t.when_date ? bucket(t.when_date, now) : 'Sem data'));

  return (
    <>
      {groups.map(([title, items], i) => (
        <TaskSection key={title} title={title} tasks={items} context="upcoming" first={i === 0} />
      ))}
      {wide && <QuickAdd defaults={when.on(addDays(startOfDay(now), 1))} placeholder="Nova tarefa para amanhã" />}
      {shown.length === 0 && <Empty icon="calendar-outline" />}
    </>
  );
}
