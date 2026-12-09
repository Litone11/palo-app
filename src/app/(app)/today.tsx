import { NewTaskButton, useCapture } from '@/components/Shell';
import { TaskSection, useSticky } from '@/components/TaskList';
import { byListOrder, isToday, listName, when } from '@/lib/lists';
import { useStore } from '@/lib/store';
import { Empty, Icon, Page, TitleIcon, useIsWide } from '@/ui';

const weekdays = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
const months = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

/** O que se decidiu fazer hoje, e por baixo o que fica para a noite. */
export default function Today() {
  const wide = useIsWide();
  const { tasks } = useStore();
  const now = new Date();
  useCapture(when.today());

  const all = useSticky(tasks.filter((t) => isToday(t, now))).sort(byListOrder);
  const evening = all.filter((t) => t.when_bucket === 'evening');
  const day = all.filter((t) => t.when_bucket !== 'evening');

  return (
    <Page
      title={listName.today}
      icon={<TitleIcon name="star-outline" />}
      subtitle={`${weekdays[now.getDay()]}, ${now.getDate()} de ${months[now.getMonth()]}`}
      actions={wide ? <NewTaskButton /> : undefined}>
      <TaskSection tasks={day} context="today" zone={{ id: 'today:day', patch: when.today() }} add={when.today()} />
      {evening.length > 0 && <TaskSection title="Esta noite" trailing={<Icon name="moon-outline" size={15} color="textTertiary" />} tasks={evening} context="today" zone={{ id: 'today:evening', patch: when.evening() }} />}
      {all.length === 0 && <Empty icon="star-outline" />}
    </Page>
  );
}
