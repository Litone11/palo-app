import type { Data } from './store';
import type { AnyTable } from './types';

/**
 * A fila das alterações por enviar.
 *
 * Cada alteração fica guardada no aparelho antes de seguir, e só sai da fila
 * quando o servidor a aceita. Sem rede espera; se a app fechar a meio, segue
 * da próxima vez que abrir. Vão pela ordem em que se fizeram, para uma tarefa
 * nunca chegar antes da pasta onde está.
 *
 * Não conhece o React nem o Supabase, para se poder testar sozinha.
 */
export type Op = {
  kind: 'insert' | 'update' | 'delete';
  table: AnyTable;
  row: string;
  fields: Record<string, unknown>;
  /** Quando se fez, no relógio deste aparelho. */
  at: string;
  /** Já se tentou enviar: pode ter chegado, por isso não se lhe junta mais nada. */
  tried?: boolean;
};

export type SendResult = { status: number; error: { code?: string; message: string; details?: string | null } | null };
export type OutboxStorage = {
  /** O que ficou por enviar, desta ou de outra janela que já fechou. `release` corre depois de estar guardado aqui. */
  load: () => Promise<{ ops: Op[]; release: () => Promise<void> }>;
  save: (ops: Op[]) => Promise<void>;
};
type Handlers = {
  /** Não deu para enviar; fica na fila e tenta-se outra vez. Avisa uma vez por cada falha seguida. */
  onStuck: () => void;
  /** O servidor recusou de vez: a alteração perdeu-se. */
  onRejected: (message: string) => void;
};

type Row = { id: string; updated_at: string };

/** Aplica uma alteração aos dados. Serve também para a repor por cima do que vem do servidor. */
export function applyOp(data: Data, op: Op): Data {
  const rows = data[op.table] as unknown as Row[];
  switch (op.kind) {
    case 'insert':
      return rows.some((r) => r.id === op.row) ? data : { ...data, [op.table]: [...rows, op.fields] };
    case 'update':
      return { ...data, [op.table]: rows.map((r) => (r.id === op.row ? { ...r, ...op.fields, updated_at: op.at } : r)) };
    case 'delete': {
      const next = { ...data, [op.table]: rows.filter((r) => r.id !== op.row) };
      // Apagar uma secção não apaga as tarefas: ficam na pasta, sem secção.
      return op.table === 'headings' ? { ...next, tasks: next.tasks.map((t) => (t.heading_id === op.row ? { ...t, heading_id: null } : t)) } : next;
    }
  }
}

const same = (a: Op, b: Op) => a.table === b.table && a.row === b.row;

/** Junta uma alteração à fila. Escrever um título letra a letra dá um pedido, não um por letra. */
export function enqueue(queue: Op[], op: Op): Op[] {
  if (op.kind === 'delete') return [...queue.filter((o) => !(same(o, op) && o.kind === 'update' && !o.tried)), op];
  if (op.kind === 'update') {
    for (let i = queue.length - 1; i >= 0; i--) {
      const o = queue[i];
      if (same(o, op)) {
        if (o.tried || o.kind === 'delete') break;
        const fields = { ...o.fields, ...op.fields, ...(o.kind === 'insert' ? { updated_at: op.at } : null) };
        return [...queue.slice(0, i), { ...o, fields, at: op.at }, ...queue.slice(i + 1)];
      }
      // Não passa para trás de uma linha nova: pode ser a pasta para onde esta vai.
      if (o.kind === 'insert') break;
    }
  }
  return [...queue, op];
}

const BATCH = 8;

/** O que pode seguir ao mesmo tempo: várias edições seguidas, a linhas diferentes. O resto vai um a um. */
export function nextBatch(queue: Op[]): Op[] {
  const batch: Op[] = [];
  for (const op of queue) {
    if (batch.length === BATCH || (batch.length && op.kind !== 'update') || batch.some((o) => same(o, op))) break;
    batch.push(op);
    if (op.kind !== 'update') break;
  }
  return batch;
}

/** As ligações que podem ficar vazias quando aquilo a que apontam já foi apagado noutro aparelho. */
const optional = ['folder_id', 'heading_id', 'note_id', 'parent_area_id'];

/** O que fazer depois da resposta: `null` tira da fila, uma alteração nova substitui-a. */
export function settle(op: Op, { status, error }: SendResult): Op | null | 'retry' | 'rejected' {
  if (!error) return null;
  // Já lá estava: chegou da outra vez e foi a resposta que se perdeu.
  if (op.kind === 'insert' && error.code === '23505') return null;
  if (status === 0 || status === 401 || status === 408 || status === 429 || status >= 500) return 'retry';
  if (error.code === '23503') {
    // A pasta (ou a secção, ou a nota) já não existe: a tarefa fica, sem ela.
    const column = /Key \((\w+)\)/.exec(error.details ?? '')?.[1];
    if (column && optional.includes(column) && op.fields[column] != null) return { ...op, fields: { ...op.fields, [column]: null } };
  }
  return 'rejected';
}

/** Quanto se espera, depois da última letra, para enviar. */
const QUIET = 400;
const MAX_WAIT = 30_000;

export function createOutbox(send: (op: Op) => PromiseLike<SendResult>, storage: OutboxStorage) {
  let queue: Op[] = [];
  let loaded = false;
  let handlers: Handlers | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let quietUntil = 0;
  let failures = 0;
  let running: Promise<void> | null = null;

  // Antes de ler o que lá estava não se escreve, para não o apagar.
  const save = () => (loaded ? storage.save(queue) : Promise.resolve());

  const attempt = async (op: Op): Promise<SendResult> => {
    try {
      return await send(op);
    } catch (e) {
      return { status: 0, error: { message: String(e) } };
    }
  };

  const drain = async () => {
    while (handlers && loaded && queue.length && Date.now() >= quietUntil) {
      const batch = nextBatch(queue).map((op): Op => ({ ...op, tried: true }));
      queue = [...batch, ...queue.slice(batch.length)];
      await save();
      const results = await Promise.all(batch.map(attempt));
      const settled = new Map(batch.map((op, i) => [op, settle(op, results[i])]));
      // Entretanto podem ter entrado outras no fim: só se mexe nas que foram.
      queue = queue.flatMap((op) => {
        const next = settled.get(op);
        if (next === undefined || next === 'retry') return [op];
        return next === null || next === 'rejected' ? [] : [next];
      });
      await save();
      batch.forEach((op, i) => {
        if (settled.get(op) === 'rejected') handlers?.onRejected(results[i].error!.message);
      });
      if ([...settled.values()].includes('retry')) {
        failures += 1;
        if (failures === 1) handlers?.onStuck();
        wake(Math.min(MAX_WAIT, 1000 * 2 ** failures));
        return;
      }
      failures = 0;
    }
  };

  /** Envia já o que houver, e acaba quando a fila ficar vazia ou deixar de dar. */
  const flush = (): Promise<void> => {
    quietUntil = 0;
    running ??= drain().finally(() => {
      running = null;
    });
    return running;
  };

  const wake = (ms: number) => {
    clearTimeout(timer);
    if (handlers) timer = setTimeout(flush, ms);
  };

  return {
    start(h: Handlers) {
      handlers = h;
      if (queue.length) wake(0);
      return () => {
        handlers = null;
        clearTimeout(timer);
      };
    },
    /** Lê o que ficou por enviar. Pode repetir-se, para apanhar o de janelas que fecharam entretanto. */
    async load(): Promise<Op[]> {
      const { ops, release } = await storage.load();
      queue = [...ops, ...queue];
      loaded = true;
      if (ops.length) await save();
      await release();
      if (queue.length) wake(0);
      return ops;
    },
    push(op: Op) {
      queue = enqueue(queue, op);
      save();
      const wait = op.kind === 'update' ? QUIET : 0;
      quietUntil = Date.now() + wait;
      wake(wait);
    },
    pending: () => queue,
    flush,
  };
}

export type Outbox = ReturnType<typeof createOutbox>;
