import AsyncStorage from '@react-native-async-storage/async-storage';
import { newId } from './uuid';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { allRows, PAGE } from './allRows';
import { useAuth } from './auth';
import { nextOccurrence } from './dates';
import { demoData } from './demo';
import { parseLine } from './markdown';
import { applyOp, createOutbox, type Op, type SendResult } from './outbox';
import { outboxStorage } from './outboxStorage';
import { supabase } from './supabase';
import { ParaCategory, ProjectStatus, type AnyTable, type ChecklistItem, type Folder, type Heading, type Note, type TableName, type Task } from './types';

/**
 * Os dados todos do utilizador, em memória.
 *
 * Uma biblioteca de tarefas e notas pessoal cabe toda num ecrã de rede, por
 * isso carrega-se de uma vez e filtra-se no cliente. As alterações aparecem
 * logo (otimistas) e vão para o Supabase atrás, por uma fila que sobrevive a
 * ficar sem rede e a fechar a app (`outbox.ts`); as que chegam de outro
 * aparelho entram pelo canal de tempo real.
 *
 * Uma cópia fica guardada no aparelho para a app abrir já com conteúdo, mesmo
 * antes de a rede responder. Quando os dados do servidor chegam, o que ainda
 * está na fila repõe-se por cima deles.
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
  addChecklistItem: (taskId: string, title: string, fields?: Partial<ChecklistItem>) => ChecklistItem;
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

const STUCK = 'Não deu para sincronizar. O que mudares fica guardado aqui e segue assim que der.';
/** Trocar de janela por uns segundos não pede tudo outra vez: o tempo real não chegou a cair. */
const AWAY = 30_000;

function send(op: Op): PromiseLike<SendResult> {
  const table = supabase.from(op.table);
  if (op.kind === 'insert') return table.insert(op.fields);
  if (op.kind === 'update') return table.update(op.fields).eq('id', op.row);
  return table.delete().eq('id', op.row);
}

const fetchAll = (table: AnyTable) =>
  allRows((after) => {
    const rows = supabase.from(table).select('*');
    return (after ? rows.gt('id', after) : rows).order('id').limit(PAGE);
  });

/** Com `demo`, os dados vêm de `demoData()` e nada vai para a rede. */
function StoreInner({ userId, demo, children }: { userId: string | null; demo: boolean; children: ReactNode }) {
  const [data, setData] = useState<Data>(() => (demo ? demoData() : empty));
  const [ready, setReady] = useState(demo);
  const [error, setError] = useState<string | null>(null);

  const [outbox] = useState(() => (userId ? createOutbox(send, outboxStorage(userId)) : null));
  // As mudanças feitas enquanto se espera pelo servidor, para as repor sobre a resposta.
  const during = useRef<((d: Data) => Data)[] | null>(null);
  const change = useCallback((fn: (d: Data) => Data) => {
    during.current?.push(fn);
    setData(fn);
  }, []);

  // Guardar a cópia local quando os dados mudam.
  useEffect(() => {
    if (userId && ready) AsyncStorage.setItem(cacheKey(userId), JSON.stringify(data)).catch(() => {});
  }, [data, userId, ready]);

  // A ligação ao servidor: a cópia local primeiro, depois a rede, e daí em
  // diante o tempo real. Ao voltar à app ou à rede, envia-se o que falta e
  // carrega-se de novo, porque o que mudou entretanto não chegou por aqui.
  useEffect(() => {
    if (!userId || !outbox) return;
    let cancelled = false;
    let loaded = false;
    let joined = false;
    let leftAt = 0;
    let refreshing: Promise<void> | null = null;
    let again: ReturnType<typeof setTimeout> | undefined;

    const load = async () => {
      // O que ficou por enviar de uma janela que fechou também conta.
      for (const op of await outbox.load()) if (!cancelled) change((d) => applyOp(d, op));
      await outbox.flush();
      if (cancelled) return;
      const waiting = outbox.pending();
      const meanwhile: ((d: Data) => Data)[] = [];
      during.current = meanwhile;
      const results = await Promise.all(tables.map(fetchAll));
      if (during.current === meanwhile) during.current = null;
      if (cancelled) return;
      const failed = results.find((r) => r.error);
      if (failed) setError(failed.status === 0 ? STUCK : `Não foi possível carregar: ${failed.error?.message}`);
      else {
        const fresh = Object.fromEntries(tables.map((t, i) => [t, results[i].data ?? []])) as unknown as Data;
        setData(meanwhile.reduce((d, fn) => fn(d), waiting.reduce(applyOp, fresh)));
      }
      loaded = !failed;
      if (failed) again = setTimeout(refresh, AWAY);
      setReady(true);
    };
    const refresh = () => {
      clearTimeout(again);
      refreshing ??= load().finally(() => {
        refreshing = null;
      });
      return refreshing;
    };

    const stop = outbox.start({
      onStuck: () => setError(STUCK),
      onRejected: (message) => {
        setError(`Não foi possível guardar: ${message}`);
        // O ecrã mostra uma coisa que o servidor recusou: volta-se ao que lá está.
        refresh();
      },
    });

    AsyncStorage.getItem(cacheKey(userId))
      .then((raw) => {
        if (cancelled || !raw) return;
        // O que se escreveu antes de a cópia abrir fica por cima dela.
        setData(outbox.pending().reduce(applyOp, { ...empty, ...JSON.parse(raw) } as Data));
        setReady(true);
      })
      .catch(() => {})
      .then(() => (cancelled ? undefined : refresh()));

    const channel = supabase.channel(`palo-${userId}`);
    for (const table of tables) {
      channel.on('postgres_changes', { event: '*', schema: 'public', table, filter: `user_id=eq.${userId}` }, (payload) => {
        const waiting = outbox.pending();
        change((current) => {
          const rows = current[table] as unknown as Row[];
          if (payload.eventType === 'DELETE') {
            const id = (payload.old as { id: string }).id;
            return { ...current, [table]: rows.filter((r) => r.id !== id) };
          }
          const incoming = payload.new as Row;
          const existing = rows.find((r) => r.id === incoming.id);
          // Um eco de uma escrita nossa mais antiga não pode desfazer uma mais nova.
          if (existing && existing.updated_at > incoming.updated_at) return current;
          const next = { ...current, [table]: existing ? rows.map((r) => (r.id === incoming.id ? incoming : r)) : [...rows, incoming] };
          // Nem o que veio de fora pode desfazer o que aqui ainda está por enviar.
          return waiting.filter((op) => op.table === table && op.row === incoming.id).reduce(applyOp, next);
        });
      });
    }
    channel.subscribe((status) => {
      if (status !== 'SUBSCRIBED') return;
      // A ligação caiu e voltou: o que mudou no meio não veio pelo canal.
      if (joined || (!loaded && !refreshing)) refresh();
      joined = true;
    });

    const app = AppState.addEventListener('change', (state) => {
      if (state === 'active' && Date.now() - leftAt > AWAY) refresh();
      else outbox.flush();
      if (state !== 'active') leftAt = Date.now();
    });
    const online = () => {
      refresh();
    };
    // Só existe no browser; na app nativa é o tempo real que avisa de que a rede voltou.
    const page = typeof window === 'undefined' || !window.addEventListener ? null : window;
    page?.addEventListener('online', online);

    return () => {
      cancelled = true;
      during.current = null;
      clearTimeout(again);
      stop();
      supabase.removeChannel(channel);
      app?.remove();
      page?.removeEventListener('online', online);
    };
  }, [userId, outbox, change]);

  // Muda já no ecrã, e vai para a fila.
  const write = useCallback(
    (op: Op) => {
      change((d) => applyOp(d, op));
      outbox?.push(op);
    },
    [change, outbox],
  );
  const insertRow = useCallback((table: AnyTable, row: Row) => write({ kind: 'insert', table, row: row.id, fields: row, at: now() }), [write]);
  const patchRow = useCallback((table: AnyTable, id: string, patch: Record<string, unknown>) => write({ kind: 'update', table, row: id, fields: patch, at: now() }), [write]);
  const deleteRow = useCallback((table: AnyTable, id: string) => write({ kind: 'delete', table, row: id, fields: {}, at: now() }), [write]);

  const store = useMemo<Store>(() => {
    const stamp = () => {
      const s = now();
      return { created_at: s, updated_at: s };
    };

    const addTask: Store['addTask'] = (fields = {}) => {
      const task: Task = {
        id: newId(),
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

    const addChecklistItem: Store['addChecklistItem'] = (taskId, title, fields = {}) => {
      const item: ChecklistItem = {
        id: newId(),
        task_id: taskId,
        title,
        is_done: false,
        sort_order: data.checklist_items.filter((c) => c.task_id === taskId).length,
        ...stamp(),
        ...fields,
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
          id: newId(),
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
        const note: Note = { id: newId(), title: '', body: '', owner: '', folder_id: null, deleted_at: null, ...stamp(), ...fields };
        insertRow('notes', note);
        return note;
      },
      updateNote: (id, patch) => patchRow('notes', id, patch),
      addHeading: (folderId, title = '') => {
        const heading: Heading = {
          id: newId(),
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
      deleteHeading: (id) => deleteRow('headings', id),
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
