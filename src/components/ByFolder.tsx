import { useCapture } from './editing';
import { groupBy, TaskSection, useSticky } from './TaskList';
import { QuickAdd } from './tasks';
import { byListOrder, isAnytime, isSomeday, listName } from '@/lib/lists';
import { byOrder, useStore } from '@/lib/store';
import type { Task } from '@/lib/types';
import { useColors } from '@/theme/theme';
import { Empty, Page, TitleIcon, useIsWide } from '@/ui';

/**
 * Tarefas agrupadas pela pasta: primeiro as soltas, depois cada pasta pela
 * ordem da sidebar. "Qualquer altura" e "Algum dia" são a mesma página.
 */
export function ByFolder({ list }: { list: 'anytime' | 'someday' }) {
  const c = useColors();
  const wide = useIsWide();
  const { tasks, folders } = useStore();
  const now = new Date();
  const defaults: Partial<Task> = list === 'someday' ? { when_bucket: 'someday' } : {};
  useCapture(defaults);

  const order = [...folders].sort(byOrder).map((f) => f.id);
  const shown = useSticky(tasks.filter((t) => (list === 'anytime' ? isAnytime(t, now) : isSomeday(t)))).sort((a, b) => order.indexOf(a.folder_id ?? '') - order.indexOf(b.folder_id ?? '') || byListOrder(a, b));
  const groups = groupBy(shown, (t) => t.folder_id ?? '');

  return (
    <Page
      title={listName[list]}
      icon={<TitleIcon name={list === 'anytime' ? 'layers' : 'archive'} tint={list === 'anytime' ? c.success : c.warning} />}>
      {groups.map(([folderId, items], i) => (
        <TaskSection
          key={folderId || 'loose'}
          title={folderId ? (folders.find((f) => f.id === folderId)?.name || 'Sem nome') : undefined}
          tasks={items}
          context={list}
          first={i === 0}
        />
      ))}
      {wide && <QuickAdd defaults={defaults} />}
      {shown.length === 0 && <Empty icon={list === 'anytime' ? 'layers-outline' : 'archive-outline'} />}
    </Page>
  );
}
