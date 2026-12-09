import { router, useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Calendar, type CalendarView } from '@/components/calendar/Calendar';
import { MonthView } from '@/components/MonthView';
import { useCapture } from '@/components/Shell';
import { groupBy, TaskSection, useSticky } from '@/components/TaskList';
import { NO_AREA, useHiddenAreas } from '@/lib/areaFilter';
import { daysFrom, monthLong } from '@/lib/dates';
import { areaOf } from '@/lib/folders';
import { byListOrder, isUpcoming, listName, when } from '@/lib/lists';
import { useStore } from '@/lib/store';
import { useColors } from '@/theme/theme';
import { layout, space } from '@/theme/tokens';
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
    return <CalendarPage view={mode} onView={setView} />;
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
  const { tasks, folders } = useStore();
  const hidden = useHiddenAreas();
  const now = new Date();
  useCapture(when.tomorrow());

  // No ecrã largo a lista vive no calendário, e esconde as áreas que ele esconde.
  const visible = (folderId: string | null) => !wide || !hidden.size || !hidden.has(areaOf(folderId, folders)?.id ?? NO_AREA);
  const shown = useSticky(tasks.filter((t) => isUpcoming(t, now) && visible(t.folder_id))).sort(
    (a, b) => (a.when_date ?? '').localeCompare(b.when_date ?? '') || byListOrder(a, b),
  );
  // Uma tarefa aberta que perdeu a data fica onde estava, num grupo à parte.
  const groups = groupBy(shown, (t) => (t.when_date ? bucket(t.when_date, now) : 'Sem data'));

  return (
    <>
      {groups.map(([title, items], i) => (
        // O primeiro grupo, se for de um só dia, ganha "Adicionar tarefa" (no telemóvel), já com essa data.
        // Em todos ficava repetido; para outro dia há o Mês.
        <TaskSection
          key={title}
          title={title}
          tasks={items}
          context="upcoming"
          first={i === 0}
          add={i === 0 && items[0].when_date && items.every((t) => t.when_date === items[0].when_date) ? when.on(new Date(items[0].when_date)) : undefined}
        />
      ))}
      {shown.length === 0 && <TaskSection tasks={[]} context="upcoming" add={when.tomorrow()} />}
      {shown.length === 0 && <Empty icon="calendar-outline" />}
    </>
  );
}

/**
 * O calendário ocupa a página toda: o cabeçalho dele faz de título. A lista
 * também vive lá dentro, para ter o mesmo painel com o mês pequeno que o dia.
 */
function CalendarPage({ view, onView }: { view: CalendarView | 'list'; onView: (v: string) => void }) {
  const c = useColors();
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Calendar
        view={view}
        onView={onView}
        list={
          <View style={styles.listColumn}>
            <UpcomingList />
          </View>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  listColumn: { width: '100%', maxWidth: layout.readingWidth + layout.pageInsetWide * 2, paddingHorizontal: layout.pageInsetWide, paddingBottom: space[12], alignSelf: 'center' },
});
