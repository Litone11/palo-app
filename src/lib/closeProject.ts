import type { useStore } from './store';
import type { Folder } from './types';

type Store = Pick<ReturnType<typeof useStore>, 'tasks' | 'updateFolder' | 'updateTask'>;

/** Conclui um projeto e o que ficou por fazer nele. Devolve como voltar atrás: reabre só o que isto fechou. */
export function closeProject({ tasks, updateFolder, updateTask }: Store, folder: Folder): () => void {
  const at = new Date().toISOString();
  const closed = tasks.filter((t) => t.folder_id === folder.id && !t.deleted_at && !t.is_completed).map((t) => t.id);
  for (const id of closed) updateTask(id, { is_completed: true, completed_at: at });
  updateFolder(folder.id, { completed_at: at });
  return () => {
    updateFolder(folder.id, { completed_at: null });
    for (const id of closed) updateTask(id, { is_completed: false, completed_at: null });
  };
}
