import { ParaCategory, type Folder, type Note, type Task } from './types';

/** As tarefas de uma pasta e dos projetos lá dentro, sem lixo. */
export function folderTasks(folder: Folder, folders: Folder[], tasks: Task[]): Task[] {
  const ids = new Set([folder.id, ...folders.filter((f) => f.parent_area_id === folder.id && !f.deleted_at).map((f) => f.id)]);
  return tasks.filter((t) => !t.deleted_at && t.folder_id && ids.has(t.folder_id));
}

export function folderNotes(folder: Folder, folders: Folder[], notes: Note[]): Note[] {
  const ids = new Set([folder.id, ...folders.filter((f) => f.parent_area_id === folder.id && !f.deleted_at).map((f) => f.id)]);
  return notes.filter((n) => !n.deleted_at && n.folder_id && ids.has(n.folder_id));
}

export function progress(tasks: Task[]): { done: number; total: number; ratio: number } {
  const total = tasks.length;
  const done = tasks.filter((t) => t.is_completed).length;
  return { done, total, ratio: total ? done / total : 0 };
}

/** A última vez que alguém mexeu em alguma coisa da pasta. */
export function lastActivity(folder: Folder, tasks: Task[], notes: Note[]): string {
  return [folder.updated_at, ...tasks.map((t) => t.updated_at), ...notes.map((n) => n.updated_at)].sort().at(-1)!;
}

/** O ícone de uma pasta nos menus: uma área é um cubo, o resto uma pasta. */
export const folderIcon = (f: Folder): 'cube-outline' | 'folder-outline' => (f.category === ParaCategory.Areas ? 'cube-outline' : 'folder-outline');

/**
 * A área de uma pasta: ela própria, se for uma área; a área do projeto, se o
 * projeto tiver uma; senão nenhuma. É a área que dá cor no calendário.
 */
export function areaOf(folderId: string | null | undefined, folders: Folder[]): Folder | null {
  if (!folderId) return null;
  const folder = folders.find((f) => f.id === folderId && !f.deleted_at);
  if (!folder) return null;
  if (folder.category === ParaCategory.Areas) return folder;
  if (!folder.parent_area_id) return null;
  return folders.find((f) => f.id === folder.parent_area_id && !f.deleted_at && f.category === ParaCategory.Areas) ?? null;
}
