import { useCallback } from 'react';

import { useToast } from '@/ui';

import { useStore } from './store';
import type { Folder } from './types';

/**
 * Concluir um projeto conclui também o que ficou por fazer nele — um projeto
 * acabado com tarefas abertas não está acabado. Fica no Registo, e o
 * "Desfazer" reabre o projeto e só as tarefas que este gesto fechou.
 */
export function useCompleteProject() {
  const { tasks, updateFolder, updateTask } = useStore();
  const toast = useToast();
  return useCallback(
    (folder: Folder) => {
      const at = new Date().toISOString();
      const closed = tasks.filter((t) => t.folder_id === folder.id && !t.deleted_at && !t.is_completed).map((t) => t.id);
      for (const id of closed) updateTask(id, { is_completed: true, completed_at: at });
      updateFolder(folder.id, { completed_at: at });
      toast('Projeto concluído', {
        label: 'Desfazer',
        onPress: () => {
          updateFolder(folder.id, { completed_at: null });
          for (const id of closed) updateTask(id, { is_completed: false, completed_at: null });
        },
      });
    },
    [tasks, updateFolder, updateTask, toast],
  );
}

/** Um projeto ainda a correr: nem concluído, nem no lixo. */
export const isActiveProject = (f: Folder) => !f.deleted_at && !f.completed_at;
