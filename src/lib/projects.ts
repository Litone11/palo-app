import { useCallback } from 'react';

import { useToast } from '@/ui';

import { closeProject } from './closeProject';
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
      const reopen = closeProject({ tasks, updateFolder, updateTask }, folder);
      toast('Projeto concluído', { label: 'Desfazer', onPress: reopen });
    },
    [tasks, updateFolder, updateTask, toast],
  );
}

/** Um projeto ainda a correr: nem concluído, nem no lixo. */
export const isActiveProject = (f: Folder) => !f.deleted_at && !f.completed_at;
