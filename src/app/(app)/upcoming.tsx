import { router, useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';

import { Calendar, CalendarBar, type CalendarView } from '@/components/calendar/Calendar';
import { MonthView } from '@/components/MonthView';
import { useCapture } from '@/components/Shell';
import { groupBy, TaskSection, useSticky } from '@/components/TaskList';
import { QuickAdd } from '@/components/tasks';
import { addDays, daysFrom, monthLong, startOfDay } from '@/lib/dates';
import { byListOrder, isUpcoming, listName, when } from '@/lib/lists';
import { useStore } from '@/lib/store';
import { useColors } from '@/theme/theme';
import { layout, space } from '@/theme/tokens';
import { Empty, Page, Segmented, Text, TitleIcon, TopBar, useIsWide } from '@/ui';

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

/**
 * Nos ecrãs largos, "Em breve" é um calendário: o mês por defeito, a semana,
 * ou a lista de sempre. No telemóvel continua a lista, com o mês à parte.
 * A escolha fica no endereço, e voltar atrás mantém-na.
 */
export default function Upcoming() {
  const wide = useIsWide();
  const { view } = useLocalSearchParams<{ view?: string }>();
  if (wide) {
    const mode = view === 'list' ? 'list' : view === 'week' ? 'week' : view === 'day' ? 'day' : 'month';
    const setView = (v: string) => router.setParams({ view: v === 'month' ? undefined : v });
    if (mode !== 'list') return <CalendarPage view={mode} onView={setView} />;
    return <ListPage onView={setView} />;
  }
  const month = view === 'month';
  return (
    <Page
      title={listName.upcoming}
      icon={<TitleIcon name="calendar-outline" />}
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

/**
 * A lista nos ecrãs largos, com a mesma barra do calendário: trocar de vista
 * não mexe no seletor, que fica sempre na ponta direita.
 */
function ListPage({ onView }: { onView: (v: string) => void }) {
  const c = useColors();
  const { tasks } = useStore();
  const now = new Date();
  const count = tasks.filter((t) => isUpcoming(t, now) && !t.is_completed).length;
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <TopBar title={listName.upcoming} icon={<TitleIcon name="calendar-outline" />} />
      <CalendarBar
        title={<Text variant="largeTitle" numberOfLines={1} accessibilityRole="header">{listName.upcoming}</Text>}
        subtitle={count ? `${count} ${count === 1 ? 'tarefa' : 'tarefas'} por fazer` : 'Nada marcado'}
        view="list"
        onView={onView}
      />
      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.listColumn} keyboardShouldPersistTaps="handled">
        <UpcomingList />
      </ScrollView>
    </View>
  );
}

/** O calendário ocupa a página toda: o cabeçalho dele faz de título. */
function CalendarPage({ view, onView }: { view: CalendarView; onView: (v: string) => void }) {
  const c = useColors();
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <TopBar title={listName.upcoming} icon={<TitleIcon name="calendar-outline" />} />
      <Calendar view={view} onView={onView} />
    </View>
  );
}

const styles = StyleSheet.create({
  listColumn: { width: '100%', maxWidth: layout.readingWidth + layout.pageInsetWide * 2, paddingHorizontal: layout.pageInsetWide, paddingBottom: space[12], alignSelf: 'center' },
});
