import { useState, type ReactNode } from 'react';
import { View } from 'react-native';
import Animated, { FadeOut, LinearTransition } from 'react-native-reanimated';

import { useStore } from '@/lib/store';
import type { Task } from '@/lib/types';
import { spring } from '@/theme/motion';
import { SectionHeader } from '@/ui';

import { useFrame } from './editing';
import { TaskRow, type RowContext } from './tasks';

// As linhas que mudam de sítio deslizam; as que saem desvanecem-se.
const move = LinearTransition.springify().damping(spring.standard.damping).stiffness(spring.standard.stiffness).mass(spring.standard.mass);
const leave = FadeOut.duration(200);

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
  const { open } = useFrame();
  return (
    <Animated.View layout={move}>
      {title ? <SectionHeader title={title} trailing={trailing} style={first ? { marginTop: 0 } : undefined} /> : null}
      {tasks.map((t) => (
        <Animated.View key={t.id} layout={move} exiting={leave}>
          <TaskRow task={t} context={context} onOpen={(x) => open(x.id)} />
        </Animated.View>
      ))}
      <View>{children}</View>
    </Animated.View>
  );
}

/**
 * Uma tarefa não desaparece debaixo do dedo. A que acabou de ser concluída
 * fica um segundo riscada; a que está aberta fica até se fechar, mesmo que
 * já não pertença à lista (passou para amanhã, mudou de projeto). Chamar com
 * a lista filtrada, antes de ordenar e agrupar.
 */
export function useSticky(tasks: Task[]): Task[] {
  const { kept } = useFrame();
  const store = useStore();
  const [seen, setSeen] = useState<string[]>([]);
  const ids = new Set(tasks.map((t) => t.id));
  const extra = seen
    .filter((id) => !ids.has(id) && kept.has(id))
    .map((id) => store.tasks.find((t) => t.id === id))
    .filter((t): t is Task => !!t && !t.deleted_at);
  const result = extra.length ? [...tasks, ...extra] : tasks;
  const key = result.map((t) => t.id).join(',');
  if (key !== seen.join(',')) setSeen(result.map((t) => t.id));
  return result;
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
