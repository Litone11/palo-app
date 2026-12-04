import { router } from 'expo-router';

import { groupBy, TaskSection } from '@/components/TaskList';
import { daysFrom, formatShortDate } from '@/lib/dates';
import { isLogbook, listName } from '@/lib/lists';
import { live, useStore } from '@/lib/store';
import type { Folder, Task } from '@/lib/types';
import { useColors } from '@/theme/theme';
import { Empty, Icon, ListRow, Page, SectionHeader, TitleIcon } from '@/ui';

function day(iso: string) {
  const d = daysFrom(iso);
  return d === 0 ? 'Hoje' : d === -1 ? 'Ontem' : formatShortDate(iso);
}

type Entry = { kind: 'task'; at: string; task: Task } | { kind: 'project'; at: string; folder: Folder };

/**
 * O que foi feito, do mais recente para trás, dia a dia. Um projeto concluído
 * aparece no dia em que acabou, por cima das tarefas desse dia.
 */
export default function Logbook() {
  const c = useColors();
  const { tasks, folders } = useStore();
  const entries: Entry[] = [
    ...live(folders).filter((f) => f.completed_at).map((folder): Entry => ({ kind: 'project', at: folder.completed_at!, folder })),
    ...tasks.filter(isLogbook).map((task): Entry => ({ kind: 'task', at: task.completed_at ?? '', task })),
  ].sort((a, b) => b.at.localeCompare(a.at));
  const groups = groupBy(entries, (e) => (e.at ? day(e.at) : 'Sem data'));

  return (
    <Page title={listName.logbook} icon={<TitleIcon name="checkmark-done-circle" tint={c.success} />}>
      {groups.map(([title, items], i) => (
        <SectionGroup key={title} title={title} first={i === 0} items={items} />
      ))}
      {entries.length === 0 && <Empty icon="checkmark-done-circle-outline" />}
    </Page>
  );
}

function SectionGroup({ title, items, first }: { title: string; items: Entry[]; first: boolean }) {
  const projects = items.flatMap((e) => (e.kind === 'project' ? [e.folder] : []));
  const done = items.flatMap((e) => (e.kind === 'task' ? [e.task] : []));
  return (
    <>
      <SectionHeader title={title} style={first ? { marginTop: 0 } : undefined} />
      {projects.map((f) => (
        <ListRow
          key={f.id}
          leading={<Icon name="checkmark-circle" size={18} tint={f.color_hex} />}
          title={f.name || 'Projeto sem nome'}
          detail="Projeto concluído"
          onPress={() => router.navigate(`/folder/${f.id}`)}
        />
      ))}
      <TaskSection tasks={done} context="logbook" />
    </>
  );
}
