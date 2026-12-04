import { useCapture } from '@/components/Shell';
import { TaskSection, useSticky } from '@/components/TaskList';
import { QuickAdd } from '@/components/tasks';
import { byListOrder, isToday, listName, when } from '@/lib/lists';
import { useStore } from '@/lib/store';
import { useColors } from '@/theme/theme';
import { Empty, Icon, Page, TitleIcon, useIsWide } from '@/ui';

const weekdays = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
const months = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

/** O que se decidiu fazer hoje, e por baixo o que fica para a noite. */
export default function Today() {
  const c = useColors();
  const wide = useIsWide();
  const { tasks } = useStore();
  const now = new Date();
  useCapture(when.today());

  const all = useSticky(tasks.filter((t) => isToday(t, now))).sort(byListOrder);
  const evening = all.filter((t) => t.when_bucket === 'evening');
  const day = all.filter((t) => t.when_bucket !== 'evening');

  return (
    <Page title={listName.today} icon={<TitleIcon name="star" tint={c.today} />} subtitle={`${weekdays[now.getDay()]}, ${now.getDate()} de ${months[now.getMonth()]}`}>
      <TaskSection tasks={day} context="today">
        {wide && <QuickAdd defaults={when.today()} placeholder="Nova tarefa para hoje" />}
      </TaskSection>
      {evening.length > 0 && <TaskSection title="Esta noite" trailing={<Icon name="moon" size={15} tint={c.evening} />} tasks={evening} context="today" />}
      {all.length === 0 && <Empty icon="star-outline" />}
    </Page>
  );
}
