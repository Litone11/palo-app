/**
 * As gavetas do método PARA. A app usa só projetos e áreas: o material de
 * consulta vive nas notas. `Resources` fica no tipo porque é um valor que a
 * base de dados conhece, mas nada o mostra nem o cria.
 */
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
  /** O que o projeto é, escrito por baixo do título. */
  notes: string;
  /** Preenchido quando o projeto foi concluído; sai da sidebar e vai para o Registo. */
  completed_at: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};

/** "Esta noite" é hoje mas para depois. "someday" só aparece em dados antigos e conta como sem data. */
export type WhenBucket = 'evening' | 'someday';

export type Task = {
  id: string;
  title: string;
  notes: string;
  /** Quando a vou fazer. Sem hora, é o dia; com `has_when_time`, há lembrete. */
  when_date: string | null;
  has_when_time: boolean;
  when_bucket: WhenBucket | null;
  /** Quanto tempo leva, em minutos, nas tarefas com hora. Sem valor, meia hora. */
  duration: number | null;
  /** Até quando tem de estar feita. Independente do "quando". */
  deadline: string | null;
  priority: Priority;
  is_completed: boolean;
  completed_at: string | null;
  sort_order: number;
  recurrence: Recurrence | null;
  folder_id: string | null;
  heading_id: string | null;
  note_id: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};

/** Uma secção dentro de um projeto ou área. */
export type Heading = {
  id: string;
  folder_id: string;
  title: string;
  sort_order: number;
  created_at: string;
  updated_at: string;
};

/** Um passo de uma tarefa: texto e visto, nada mais. */
export type ChecklistItem = {
  id: string;
  task_id: string;
  title: string;
  is_done: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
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

/** As tabelas com lixo (`deleted_at`). Secções e passos apagam-se de vez. */
export type TableName = 'folders' | 'tasks' | 'notes';
export type AnyTable = TableName | 'headings' | 'checklist_items';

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
