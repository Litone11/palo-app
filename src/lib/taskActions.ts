import { useCallback, useMemo } from 'react';

import { useToast } from '@/ui';

import { haptic } from './haptics';
import { when } from './lists';
import { useStore } from './store';
import type { Task } from './types';

export type WhenChoice = 'today' | 'evening' | 'tomorrow' | 'someday' | 'clear';

/**
 * O que se faz a uma ou várias tarefas de uma vez: o menu de contexto, a
 * barra da seleção, os atalhos e os gestos usam todos isto.
 */
export function useTaskActions() {
  const store = useStore();
  const toast = useToast();
  const { tasks, updateTask, toggleTask, trash, restore } = store;
  const find = useCallback((ids: string[]) => ids.map((id) => tasks.find((t) => t.id === id)).filter((t): t is Task => !!t), [tasks]);

  return useMemo(
    () => ({
      setWhen: (ids: string[], choice: WhenChoice) => {
        for (const id of ids) updateTask(id, when[choice]());
      },
      setWhenDate: (ids: string[], d: Date) => {
        for (const id of ids) updateTask(id, when.on(d));
      },
      move: (ids: string[], folderId: string | null) => {
        for (const id of ids) updateTask(id, { folder_id: folderId, heading_id: null });
      },
      /** Conclui todas; se já estavam todas concluídas, reabre-as. */
      complete: (ids: string[]) => {
        const list = find(ids);
        const allDone = list.every((t) => t.is_completed);
        for (const t of list) if (t.is_completed === allDone) toggleTask(t);
        haptic('tap');
      },
      trash: (ids: string[]) => {
        for (const id of ids) trash('tasks', id);
        haptic('destructive');
        toast(ids.length === 1 ? 'Tarefa apagada' : `${ids.length} tarefas apagadas`, {
          label: 'Desfazer',
          onPress: () => ids.forEach((id) => restore('tasks', id)),
        });
      },
    }),
    [find, updateTask, toggleTask, trash, restore, toast],
  );
}
