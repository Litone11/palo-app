import AsyncStorage from '@react-native-async-storage/async-storage';
import { randomUUID } from 'expo-crypto';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { useAuth } from './auth';
import { nextOccurrence } from './dates';
import { demoData } from './demo';
import { parseLine } from './markdown';
import { supabase } from './supabase';
import { ParaCategory, ProjectStatus, type AnyTable, type ChecklistItem, type Folder, type Heading, type Note, type TableName, type Task } from './types';

/**
 * Os dados todos do utilizador, em memória.
 *
 * Uma biblioteca de tarefas e notas pessoal cabe toda num ecrã de rede, por
 * isso carrega-se de uma vez e filtra-se no cliente. As alterações aparecem
 * logo (otimistas) e vão para o Supabase atrás; as que chegam de outro
 * aparelho entram pelo canal de tempo real.
 *
 * Uma cópia fica guardada no aparelho para a app abrir já com conteúdo, mesmo
 * antes de a rede responder.
 */
export type Data = { folders: Folder[]; tasks: Task[]; notes: Note[]; headings: Heading[]; checklist_items: ChecklistItem[] };
const empty: Data = { folders: [], tasks: [], notes: [], headings: [], checklist_items: [] };
const tables: AnyTable[] = ['folders', 'tasks', 'notes', 'headings', 'checklist_items'];

type Store = Data & {
  ready: boolean;
  error: string | null;
  clearError: () => void;
  addTask: (fields?: Partial<Task>) => Task;
  updateTask: (id: string, patch: Partial<Task>) => void;
  toggleTask: (task: Task) => void;
  /** Dá às tarefas a ordem desta lista (só escreve as que mudam de lugar). */
  reorderTasks: (ids: string[]) => void;
  addFolder: (fields: Partial<Folder> & { name: string }) => Folder;
  updateFolder: (id: string, patch: Partial<Folder>) => void;
  addNote: (fields?: Partial<Note>) => Note;
  updateNote: (id: string, patch: Partial<Note>) => void;
  addHeading: (folderId: string, title?: string) => Heading;
  updateHeading: (id: string, patch: Partial<Heading>) => void;
  deleteHeading: (id: string) => void;
  addChecklistItem: (taskId: string, title: string) => ChecklistItem;
  updateChecklistItem: (id: string, patch: Partial<ChecklistItem>) => void;
  deleteChecklistItem: (id: string) => void;
  trash: (table: TableName, id: string) => void;
  restore: (table: TableName, id: string) => void;
  purge: (table: TableName, id: string) => void;
};

const StoreContext = createContext<Store | null>(null);
// v2: o esquema da fase 2 (quando/prazo, secções, checklist). Uma cópia antiga não serve.
const cacheKey = (userId: string) => `palo.cache.v2.${userId}`;
const now = () => new Date().toISOString();

/** Trocar de conta monta um armazém novo — nada da conta anterior fica em memória. */
export function StoreProvider({ children }: { children: ReactNode }) {
  const { session, demo } = useAuth();
  const userId = session?.user.id ?? null;
  return <StoreInner key={demo ? 'demo' : (userId ?? 'signed-out')} userId={demo ? null : userId} demo={demo}>{children}</StoreInner>;
}

type Row = { id: string; updated_at: string };

/** Com `demo`, os dados vêm de `demoData()` e nada vai para a rede. */
function StoreInner({ userId, demo, children }: { userId: string | null; demo: boolean; children: ReactNode }) {
  const [data, setData] = useState<Data>(() => (demo ? demoData() : empty));
  const [ready, setReady] = useState(demo);
  const [error, setError] = useState<string | null>(null);

  // Carregar: primeiro a cópia local, depois a rede.
  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    AsyncStorage.getItem(cacheKey(userId)).then((raw) => {
      if (!cancelled && raw) {
        setData({ ...empty, ...JSON.parse(raw) });
        setReady(true);
      }
    });
    Promise.all(tables.map((t) => supabase.from(t).select('*'))).then((results) => {
      if (cancelled) return;
      const failure = results.find((r) => r.error)?.error;
      if (failure) setError(`Não foi possível carregar: ${failure.message}`);
      else setData(Object.fromEntries(tables.map((t, i) => [t, results[i].data ?? []])) as unknown as Data);
      setReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  // Guardar a cópia local quando os dados mudam.
  useEffect(() => {
    if (userId && ready) AsyncStorage.setItem(cacheKey(userId), JSON.stringify(data)).catch(() => {});
  }, [data, userId, ready]);

  // Tempo real: o que muda noutro aparelho entra aqui.
  useEffect(() => {
    if (!userId) return;
    const channel = supabase.channel(`palo-${userId}`);
    for (const table of tables) {
      channel.on('postgres_changes', { event: '*', schema: 'public', table, filter: `user_id=eq.${userId}` }, (payload) => {
        setData((current) => {
          const rows = current[table] as unknown as Row[];
          if (payload.eventType === 'DELETE') {
            const id = (payload.old as { id: string }).id;
            return { ...current, [table]: rows.filter((r) => r.id !== id) };
          }
          const incoming = payload.new as Row;
          const existing = rows.find((r) => r.id === incoming.id);
          // Um eco de uma escrita nossa mais antiga não pode desfazer uma mais nova.
          if (existing && existing.updated_at > incoming.updated_at) return current;
          return { ...current, [table]: existing ? rows.map((r) => (r.id === incoming.id ? incoming : r)) : [...rows, incoming] };
        });
      });
    }
    channel.subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId]);

  const report = useCallback((what: string) => (result: { error: { message: string } | null }) => {
    if (result.error) setError(`${what}: ${result.error.message}`);
  }, []);

  const insertRow = useCallback(
    (table: AnyTable, row: Row) => {
      setData((d) => ({ ...d, [table]: [...(d[table] as unknown as Row[]), row] }));
      if (!demo) supabase.from(table).insert(row).then(report('Não foi possível guardar'));
    },
    [report, demo],
  );

  // Escrever um título letra a letra não pode ser um pedido por letra: as
  // alterações à mesma linha juntam-se e vão de uma vez, 400 ms depois da última.
  const pending = useRef(new Map<string, { patch: Record<string, unknown>; timer: ReturnType<typeof setTimeout> }>());

  const patchRow = useCallback(
    (table: AnyTable, id: string, patch: Record<string, unknown>) => {
      const stamped = { ...patch, updated_at: now() };
      setData((d) => ({ ...d, [table]: (d[table] as unknown as Row[]).map((r) => (r.id === id ? { ...r, ...stamped } : r)) }));
      if (demo) return;
      const key = `${table}:${id}`;
      const queued = pending.current.get(key);
      if (queued) clearTimeout(queued.timer);
      const merged = { ...(queued?.patch ?? {}), ...patch };
      const timer = setTimeout(() => {
        pending.current.delete(key);
        supabase.from(table).update(merged).eq('id', id).then(report('Não foi possível guardar'));
      }, 400);
      pending.current.set(key, { patch: merged, timer });
    },
    [report, demo],
  );

  const deleteRow = useCallback(
    (table: AnyTable, id: string) => {
      setData((d) => ({ ...d, [table]: (d[table] as unknown as Row[]).filter((r) => r.id !== id) }));
      if (!demo) supabase.from(table).delete().eq('id', id).then(report('Não foi possível apagar'));
    },
    [report, demo],
  );

  const store = useMemo<Store>(() => {
    const stamp = () => {
      const s = now();
      return { created_at: s, updated_at: s };
    };

    const addTask: Store['addTask'] = (fields = {}) => {
      const task: Task = {
        id: randomUUID(),
        title: '',
        notes: '',
        when_date: null,
        has_when_time: false,
        when_bucket: null,
        duration: null,
        priority: 4,
        is_completed: false,
        completed_at: null,
        // Uma tarefa nova vai para o fim da lista onde foi criada.
        sort_order: data.tasks.reduce((max, t) => Math.max(max, t.sort_order), 0) + 1,
        recurrence: null,
        folder_id: null,
        heading_id: null,
        note_id: null,
        deleted_at: null,
        ...stamp(),
        ...fields,
      };
      insertRow('tasks', task);
      return task;
    };

    const addChecklistItem: Store['addChecklistItem'] = (taskId, title) => {
      const item: ChecklistItem = {
        id: randomUUID(),
        task_id: taskId,
        title,
        is_done: false,
        sort_order: data.checklist_items.filter((c) => c.task_id === taskId).length,
        ...stamp(),
      };
      insertRow('checklist_items', item);
      return item;
    };

    return {
      ...data,
      ready,
      error,
      clearError: () => setError(null),
      addTask,
      updateTask: (id, patch) => patchRow('tasks', id, patch),
      // Fechar uma recorrente deixa-a no registo e cria a próxima, com os mesmos passos por fazer.
      toggleTask: (task) => {
        if (task.is_completed) {
          patchRow('tasks', task.id, { is_completed: false, completed_at: null });
          return;
        }
        patchRow('tasks', task.id, { is_completed: true, completed_at: now() });
        if (task.recurrence && task.when_date) {
          let next = nextOccurrence(new Date(task.when_date), task.recurrence);
          while (next <= new Date()) next = nextOccurrence(next, task.recurrence);
          const clone = addTask({
            title: task.title,
            notes: task.notes,
            when_date: next.toISOString(),
            has_when_time: task.has_when_time,
            duration: task.duration,
            priority: task.priority,
            folder_id: task.folder_id,
            heading_id: task.heading_id,
            recurrence: task.recurrence,
          });
          for (const item of data.checklist_items.filter((c) => c.task_id === task.id)) addChecklistItem(clone.id, item.title);
        }
      },
      // As tarefas trocam entre si os lugares que já tinham: a mesma tarefa
      // aparece noutras listas (Hoje, o projeto), e aí a ordem não se baralha.
      // Lugares repetidos afastam-se, para a ordem nova ficar mesmo assim.
      reorderTasks: (ids) => {
        const rows = ids.map((id) => data.tasks.find((x) => x.id === id)).filter((t): t is Task => !!t);
        const slots = rows.map((t) => t.sort_order).sort((a, b) => a - b);
        for (let i = 1; i < slots.length; i++) if (slots[i] <= slots[i - 1]) slots[i] = slots[i - 1] + 1;
        rows.forEach((t, i) => {
          if (t.sort_order !== slots[i]) patchRow('tasks', t.id, { sort_order: slots[i] });
        });
      },
      addFolder: (fields) => {
        const folder: Folder = {
          id: randomUUID(),
          color_hex: '#5B74C4',
          icon_name: 'folder',
          sort_order: data.folders.length,
          is_archived: false,
          category: ParaCategory.Projects,
          status: ProjectStatus.NotStarted,
          parent_area_id: null,
          notes: '',
          completed_at: null,
          deleted_at: null,
          ...stamp(),
          ...fields,
        };
        insertRow('folders', folder);
        return folder;
      },
      updateFolder: (id, patch) => patchRow('folders', id, patch),
      addNote: (fields = {}) => {
        const note: Note = { id: randomUUID(), title: '', body: '', owner: '', folder_id: null, deleted_at: null, ...stamp(), ...fields };
        insertRow('notes', note);
        return note;
      },
      updateNote: (id, patch) => patchRow('notes', id, patch),
      addHeading: (folderId, title = '') => {
        const heading: Heading = {
          id: randomUUID(),
          folder_id: folderId,
          title,
          color_hex: null,
          sort_order: data.headings.filter((h) => h.folder_id === folderId).length,
          ...stamp(),
        };
        insertRow('headings', heading);
        return heading;
      },
      updateHeading: (id, patch) => patchRow('headings', id, patch),
      // Apagar uma secção não apaga as tarefas: ficam na pasta, sem secção.
      deleteHeading: (id) => {
        setData((d) => ({ ...d, tasks: d.tasks.map((t) => (t.heading_id === id ? { ...t, heading_id: null } : t)) }));
        deleteRow('headings', id);
      },
      addChecklistItem,
      updateChecklistItem: (id, patch) => patchRow('checklist_items', id, patch),
      deleteChecklistItem: (id) => deleteRow('checklist_items', id),
      trash: (table, id) => patchRow(table, id, { deleted_at: now() }),
      restore: (table, id) => patchRow(table, id, { deleted_at: null }),
      purge: (table, id) => deleteRow(table, id),
    };
  }, [data, ready, error, insertRow, patchRow, deleteRow]);

  return <StoreContext.Provider value={store}>{children}</StoreContext.Provider>;
}

export function useStore(): Store {
  const store = useContext(StoreContext);
  if (!store) throw new Error('useStore fora do StoreProvider');
  return store;
}

// Seletores partilhados pelos ecrãs.
export const live = <T extends { deleted_at: string | null }>(rows: T[]) => rows.filter((r) => !r.deleted_at);

export const byOrder = (a: Folder, b: Folder) => a.sort_order - b.sort_order || a.name.localeCompare(b.name);
/** Pelo nome, como num dicionário: sem olhar a maiúsculas nem a acentos. */
export const byName = (a: Folder, b: Folder) => a.name.localeCompare(b.name, 'pt', { sensitivity: 'base' }) || a.sort_order - b.sort_order;

export const noteTitle = (note: Note) => note.title.trim() || 'Nota sem título';

/** A primeira linha de texto que não é título, sem a sintaxe de markdown. */
export const noteExcerpt = (note: Note) =>
  note.body
    .split('\n')
    .map((l) => parseLine(l.trim()))
    .find((b) => b.kind[0] !== 'h' && b.text.trim())
    ?.text.trim() ?? '';
