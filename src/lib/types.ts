/** As quatro gavetas do método PARA, pela ordem da urgência. */
export enum ParaCategory {
  Projects = 0,
  Areas = 1,
  Resources = 2,
  Archive = 3,
}

export enum ProjectStatus {
  NotStarted = 0,
  InProgress = 1,
  Review = 2,
}

export type Priority = 1 | 2 | 3 | 4;

export type Recurrence =
  | { kind: 'daily' }
  | { kind: 'weekdays' }
  /** 1 = domingo … 7 = sábado, como no `Calendar` da app Swift. */
  | { kind: 'weekly'; weekday: number }
  | { kind: 'monthly'; day: number };

/** Área, projeto, recurso ou arquivo: a mesma entidade, como na app Swift. */
export type Folder = {
  id: string;
  name: string;
  color_hex: string;
  icon_name: string;
  sort_order: number;
  is_archived: boolean;
  category: ParaCategory;
  status: ProjectStatus;
  deadline: string | null;
  parent_area_id: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};

export type Task = {
  id: string;
  title: string;
  notes: string;
  due_date: string | null;
  has_due_time: boolean;
  priority: Priority;
  is_completed: boolean;
  completed_at: string | null;
  sort_order: number;
  recurrence: Recurrence | null;
  parent_id: string | null;
  folder_id: string | null;
  note_id: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};

export type Note = {
  id: string;
  title: string;
  body: string;
  deadline: string | null;
  owner: string;
  folder_id: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};

export type TableName = 'folders' | 'tasks' | 'notes';
export type RowOf<T extends TableName> = T extends 'folders' ? Folder : T extends 'tasks' ? Task : Note;

export const categoryName: Record<ParaCategory, string> = {
  [ParaCategory.Projects]: 'Projetos',
  [ParaCategory.Areas]: 'Áreas',
  [ParaCategory.Resources]: 'Recursos',
  [ParaCategory.Archive]: 'Arquivo',
};

export const statusName: Record<ProjectStatus, string> = {
  [ProjectStatus.NotStarted]: 'Por começar',
  [ProjectStatus.InProgress]: 'Em curso',
  [ProjectStatus.Review]: 'Em revisão',
};

export const recurrenceName = (rule: Recurrence): string =>
  ({ daily: 'Todos os dias', weekdays: 'Dias úteis', weekly: 'Todas as semanas', monthly: 'Todos os meses' })[rule.kind];

/** Os tons das pastas — os mesmos seis da app Swift, legíveis nos dois temas. */
export const folderColors = ['#5B74C4', '#3F8C94', '#5E9478', '#B08A3E', '#C0657A', '#7C7F88'];
