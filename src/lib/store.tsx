import AsyncStorage from '@react-native-async-storage/async-storage';
import { randomUUID } from 'expo-crypto';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { useAuth } from './auth';
import { demoData } from './demo';
import { nextOccurrence } from './dates';
import { supabase } from './supabase';
import { ParaCategory, ProjectStatus, type Folder, type Note, type Task, type TableName } from './types';

/**
 * Os dados todos do utilizador, em memória.
 *
 * Uma biblioteca de tarefas e notas pessoal cabe toda num ecrã de rede, por
 * isso carrega-se de uma vez e filtra-se no cliente — como os `@Query` da app
 * Swift. As alterações aparecem logo (otimistas) e vão para o Supabase atrás;
 * as que chegam de outro aparelho entram pelo canal de tempo real.
 *
 * Uma cópia fica guardada no aparelho para a app abrir já com conteúdo, mesmo
 * antes de a rede responder.
 */
type Data = { folders: Folder[]; tasks: Task[]; notes: Note[] };
const empty: Data = { folders: [], tasks: [], notes: [] };

type Store = Data & {
  ready: boolean;
  error: string | null;
  clearError: () => void;
  addTask: (fields: Partial<Task> & { title: string }) => Task;
  updateTask: (id: string, patch: Partial<Task>) => void;
  toggleTask: (task: Task) => void;
  addFolder: (fields: Partial<Folder> & { name: string }) => Folder;
  updateFolder: (id: string, patch: Partial<Folder>) => void;
  addNote: (fields?: Partial<Note>) => Note;
  updateNote: (id: string, patch: Partial<Note>) => void;
  trash: (table: TableName, id: string) => void;
  restore: (table: TableName, id: string) => void;
  purge: (table: TableName, id: string) => void;
};

const StoreContext = createContext<Store | null>(null);
const cacheKey = (userId: string) => `palo.cache.${userId}`;
const now = () => new Date().toISOString();

/** Trocar de conta monta um armazém novo — nada da conta anterior fica em memória. */
export function StoreProvider({ children }: { children: ReactNode }) {
  const { session, demo } = useAuth();
  const userId = session?.user.id ?? null;
  return <StoreInner key={demo ? 'demo' : (userId ?? 'signed-out')} userId={demo ? null : userId} demo={demo}>{children}</StoreInner>;
}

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
        setData(JSON.parse(raw));
        setReady(true);
      }
    });
    Promise.all([
      supabase.from('folders').select('*'),
      supabase.from('tasks').select('*'),
      supabase.from('notes').select('*'),
    ]).then(([folders, tasks, notes]) => {
      if (cancelled) return;
      const failure = folders.error ?? tasks.error ?? notes.error;
      if (failure) {
        setError(`Não foi possível carregar: ${failure.message}`);
      } else {
        setData({ folders: folders.data as Folder[], tasks: tasks.data as Task[], notes: notes.data as Note[] });
      }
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
    for (const table of ['folders', 'tasks', 'notes'] as const) {
      channel.on('postgres_changes', { event: '*', schema: 'public', table, filter: `user_id=eq.${userId}` }, (payload) => {
        setData((current) => {
          const rows = current[table] as { id: string; updated_at: string }[];
          if (payload.eventType === 'DELETE') {
            const id = (payload.old as { id: string }).id;
            return { ...current, [table]: rows.filter((r) => r.id !== id) };
          }
          const incoming = payload.new as { id: string; updated_at: string };
          const existing = rows.find((r) => r.id === incoming.id);
          // Um eco de uma escrita nossa mais antiga não pode desfazer uma mais nova.
          if (existing && existing.updated_at > incoming.updated_at) return current;
          return {
            ...current,
            [table]: existing ? rows.map((r) => (r.id === incoming.id ? incoming : r)) : [...rows, incoming],
          };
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
    <T extends { id: string }>(table: TableName, row: T) => {
      setData((d) => ({ ...d, [table]: [...(d[table] as unknown as T[]), row] }));
      if (!demo) supabase.from(table).insert(row).then(report('Não foi possível guardar'));
    },
    [report, demo],
  );

  // Escrever um título letra a letra não pode ser um pedido por letra: as
  // alterações à mesma linha juntam-se e vão de uma vez, 400 ms depois da última.
  const pending = useRef(new Map<string, { table: TableName; id: string; patch: Record<string, unknown>; timer: ReturnType<typeof setTimeout> }>());

  const patchRow = useCallback(
    (table: TableName, id: string, patch: Record<string, unknown>) => {
      const stamped = { ...patch, updated_at: now() };
      setData((d) => ({
        ...d,
        [table]: (d[table] as { id: string }[]).map((r) => (r.id === id ? { ...r, ...stamped } : r)),
      }));
      if (demo) return;
      const key = `${table}:${id}`;
      const queued = pending.current.get(key);
      if (queued) clearTimeout(queued.timer);
      const merged = { ...(queued?.patch ?? {}), ...patch };
      const timer = setTimeout(() => {
        pending.current.delete(key);
        supabase.from(table).update(merged).eq('id', id).then(report('Não foi possível guardar'));
      }, 400);
      pending.current.set(key, { table, id, patch: merged, timer });
    },
    [report, demo],
  );

  const store = useMemo<Store>(() => {
    const addTask: Store['addTask'] = (fields) => {
      const stamp = now();
      const task: Task = {
        id: randomUUID(),
        notes: '',
        due_date: null,
        has_due_time: false,
        priority: 4,
        is_completed: false,
        completed_at: null,
        sort_order: 0,
        recurrence: null,
        parent_id: null,
        folder_id: null,
        note_id: null,
        created_at: stamp,
        updated_at: stamp,
        deleted_at: null,
        ...fields,
      };
      insertRow('tasks', task);
      return task;
    };

    return {
      ...data,
      ready,
      error,
      clearError: () => setError(null),
      addTask,
      updateTask: (id, patch) => patchRow('tasks', id, patch),
      // Fechar uma recorrente deixa-a no histórico e cria a próxima, como na app Swift.
      toggleTask: (task) => {
        if (task.is_completed) {
          patchRow('tasks', task.id, { is_completed: false, completed_at: null });
          return;
        }
        patchRow('tasks', task.id, { is_completed: true, completed_at: now() });
        if (task.recurrence && task.due_date) {
          let next = nextOccurrence(new Date(task.due_date), task.recurrence);
          while (next <= new Date()) next = nextOccurrence(next, task.recurrence);
          addTask({
            title: task.title,
            notes: task.notes,
            due_date: next.toISOString(),
            has_due_time: task.has_due_time,
            priority: task.priority,
            folder_id: task.folder_id,
            recurrence: task.recurrence,
          });
        }
      },
      addFolder: (fields) => {
        const stamp = now();
        const folder: Folder = {
          id: randomUUID(),
          color_hex: '#5B74C4',
          icon_name: 'folder',
          sort_order: data.folders.length,
          is_archived: false,
          category: ParaCategory.Projects,
          status: ProjectStatus.NotStarted,
          deadline: null,
          parent_area_id: null,
          created_at: stamp,
          updated_at: stamp,
          deleted_at: null,
          ...fields,
        };
        insertRow('folders', folder);
        return folder;
      },
      updateFolder: (id, patch) => patchRow('folders', id, patch),
      addNote: (fields = {}) => {
        const stamp = now();
        const note: Note = {
          id: randomUUID(),
          title: '',
          body: '',
          deadline: null,
          owner: '',
          folder_id: null,
          created_at: stamp,
          updated_at: stamp,
          deleted_at: null,
          ...fields,
        };
        insertRow('notes', note);
        return note;
      },
      updateNote: (id, patch) => patchRow('notes', id, patch),
      trash: (table, id) => patchRow(table, id, { deleted_at: now() }),
      restore: (table, id) => patchRow(table, id, { deleted_at: null }),
      purge: (table, id) => {
        setData((d) => ({ ...d, [table]: (d[table] as { id: string }[]).filter((r) => r.id !== id) }));
        if (!demo) supabase.from(table).delete().eq('id', id).then(report('Não foi possível apagar'));
      },
    };
  }, [data, ready, error, insertRow, patchRow, report, demo]);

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

export const byDue = (a: Task, b: Task) => {
  const da = a.due_date ?? '9999';
  const db = b.due_date ?? '9999';
  return da.localeCompare(db) || a.priority - b.priority || a.created_at.localeCompare(b.created_at);
};

export const noteTitle = (note: Note) => note.title.trim() || 'Nota sem título';

export const noteExcerpt = (note: Note) =>
  note.body
    .split('\n')
    .map((l) => l.trim())
    .find((l) => l && !l.startsWith('#')) ?? '';
