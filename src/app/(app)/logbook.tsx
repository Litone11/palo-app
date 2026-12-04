import { groupBy, TaskSection } from '@/components/TaskList';
import { daysFrom, formatShortDate } from '@/lib/dates';
import { isLogbook, listName } from '@/lib/lists';
import { useStore } from '@/lib/store';
import { useColors } from '@/theme/theme';
import { Empty, Page, TitleIcon } from '@/ui';

function day(iso: string) {
  const d = daysFrom(iso);
  return d === 0 ? 'Hoje' : d === -1 ? 'Ontem' : formatShortDate(iso);
}

/** O que foi feito, do mais recente para trás, dia a dia. */
export default function Logbook() {
  const c = useColors();
  const { tasks } = useStore();
  const done = tasks.filter(isLogbook).sort((a, b) => (b.completed_at ?? '').localeCompare(a.completed_at ?? ''));
  const groups = groupBy(done, (t) => (t.completed_at ? day(t.completed_at) : 'Sem data'));
  return (
    <Page title={listName.logbook} icon={<TitleIcon name="checkmark-done-circle" tint={c.success} />}>
      {groups.map(([title, items], i) => <TaskSection key={title} title={title} tasks={items} context="logbook" first={i === 0} />)}
      {done.length === 0 && <Empty icon="checkmark-done-circle-outline" />}
    </Page>
  );
}
