import type { ReactNode } from 'react';
import { View } from 'react-native';

import type { Task } from '@/lib/types';
import { SectionHeader } from '@/ui';

import { useOpenTask } from './Shell';
import { TaskRow, type RowContext } from './tasks';

/** Um bloco de tarefas com cabeçalho opcional — a peça de que as listas são feitas. */
export function TaskSection({
  title,
  tasks,
  context,
  trailing,
  first,
  children,
}: {
  title?: string;
  tasks: Task[];
  context: RowContext;
  trailing?: ReactNode;
  first?: boolean;
  children?: ReactNode;
}) {
  const open = useOpenTask();
  return (
    <View>
      {title ? <SectionHeader title={title} trailing={trailing} style={first ? { marginTop: 0 } : undefined} /> : null}
      {tasks.map((t) => <TaskRow key={t.id} task={t} context={context} onOpen={(x) => open(x.id)} />)}
      {children}
    </View>
  );
}

/** Agrupa mantendo a ordem em que cada grupo aparece pela primeira vez. */
export function groupBy<T>(items: T[], key: (item: T) => string): [string, T[]][] {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const k = key(item);
    const list = groups.get(k);
    if (list) list.push(item);
    else groups.set(k, [item]);
  }
  return [...groups.entries()];
}
