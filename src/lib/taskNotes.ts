import { useMemo } from 'react';

import { linkedTaskIds } from './markdown';
import { live, useStore } from './store';
import type { Note, Task } from './types';

/**
 * A nota onde cada tarefa está metida: a que a tem no texto, ou, à falta
 * disso, a do `note_id`. Uma tarefa só vive numa nota de cada vez.
 */
export function useTaskNotes(): (task: Task) => Note | undefined {
  const { notes } = useStore();
  return useMemo(() => {
    const byTask = new Map<string, Note>();
    const byId = new Map<string, Note>();
    for (const n of live(notes)) {
      byId.set(n.id, n);
      for (const id of linkedTaskIds(n.body)) if (!byTask.has(id)) byTask.set(id, n);
    }
    return (task: Task) => byTask.get(task.id) ?? (task.note_id ? byId.get(task.note_id) : undefined);
  }, [notes]);
}
