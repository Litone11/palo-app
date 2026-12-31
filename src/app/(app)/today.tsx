import { NewTaskButton, useCapture } from '@/components/Shell';
import { TaskSection, useSticky } from '@/components/TaskList';
import { byListOrder, isToday, listName, when } from '@/lib/lists';
import { useStore } from '@/lib/store';
import { Empty, Page, TitleIcon } from '@/ui';

const weekdays = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
const months = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

/** O que se decidiu fazer hoje. */
export default function Today() {
  const { tasks } = useStore();
  const now = new Date();
  useCapture(when.today());

  const all = useSticky(tasks.filter((t) => isToday(t, now))).sort(byListOrder);

  return (
    <Page
      title={listName.today}
      icon={<TitleIcon name="star-outline" />}
      subtitle={`${weekdays[now.getDay()]}, ${now.getDate()} de ${months[now.getMonth()]}`}
      actions={<NewTaskButton />}>
      <TaskSection tasks={all} context="today" />
      {all.length === 0 && <Empty icon="star-outline" />}
    </Page>
  );
}
