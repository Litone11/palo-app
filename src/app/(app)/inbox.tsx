import { useCapture } from '@/components/Shell';
import { TaskSection, useSticky } from '@/components/TaskList';
import { QuickAdd } from '@/components/tasks';
import { byListOrder, isInbox, listName } from '@/lib/lists';
import { useStore } from '@/lib/store';
import { useColors } from '@/theme/theme';
import { Empty, Page, TitleIcon, useIsWide } from '@/ui';

/** O que entrou e ainda ninguém arrumou: sem pasta e sem data. */
export default function Inbox() {
  const c = useColors();
  const wide = useIsWide();
  const { tasks } = useStore();
  useCapture({});
  const shown = useSticky(tasks.filter(isInbox)).sort(byListOrder);
  return (
    <Page title={listName.inbox} icon={<TitleIcon name="file-tray" tint={c.accent} />}>
      <TaskSection tasks={shown} context="inbox">
        {wide && <QuickAdd />}
      </TaskSection>
      {shown.length === 0 && <Empty icon="file-tray-outline" />}
    </Page>
  );
}
