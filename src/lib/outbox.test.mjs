// Corre com `npm test`: o Node lê o TypeScript sozinho, sem mais nada instalado.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { applyOp, createOutbox, enqueue, nextBatch, settle } from './outbox.ts';

const at = '2026-01-01T00:00:00Z';
const ins = (table, row, fields = {}) => ({ kind: 'insert', table, row, fields: { id: row, ...fields }, at });
const upd = (table, row, fields) => ({ kind: 'update', table, row, fields, at });
const del = (table, row) => ({ kind: 'delete', table, row, fields: {}, at });
const ok = { status: 201, error: null };
const offline = { status: 0, error: { message: 'Failed to fetch' } };
const queueOf = (...ops) => ops.reduce(enqueue, []);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** O "disco" do aparelho: sobrevive a fechar a app. */
const disk = (ops = []) => ({
  ops,
  async load() {
    return { ops: this.ops, release: async () => {} };
  },
  async save(next) {
    this.ops = structuredClone(next);
  },
});
const open = async (send, storage) => {
  const said = [];
  const box = createOutbox(send, storage);
  const stop = box.start({ onStuck: () => said.push('stuck'), onRejected: (m) => said.push(m) });
  await box.load();
  return { box, stop, said };
};

test('escrever letra a letra junta-se num pedido', () => {
  const q = queueOf(upd('tasks', 'a', { title: 'l' }), upd('tasks', 'b', { title: 'x' }), upd('tasks', 'a', { title: 'li', notes: 'n' }));
  assert.equal(q.length, 2);
  assert.deepEqual(q[0].fields, { title: 'li', notes: 'n' });
});

test('uma tarefa não passa à frente da pasta nova para onde foi', () => {
  const q = queueOf(ins('tasks', 't'), ins('folders', 'f'), upd('tasks', 't', { folder_id: 'f' }));
  assert.deepEqual(q.map((o) => [o.kind, o.row]), [['insert', 't'], ['insert', 'f'], ['update', 't']]);
});

test('ao que já se tentou enviar não se junta mais nada', () => {
  const q = enqueue([{ ...ins('tasks', 't'), tried: true }], upd('tasks', 't', { title: 'x' }));
  assert.equal(q.length, 2);
});

test('só edições a linhas diferentes seguem ao mesmo tempo', () => {
  const [a, b] = [upd('tasks', 'a', {}), upd('tasks', 'b', {})];
  assert.deepEqual(nextBatch([a, b, ins('tasks', 'c')]), [a, b]);
  assert.equal(nextBatch([a, { ...a }]).length, 1);
  assert.equal(nextBatch([ins('tasks', 'c'), a]).length, 1);
});

test('distinguir falta de rede, repetido e recusado', () => {
  const op = ins('tasks', 't', { folder_id: 'f' });
  assert.equal(settle(op, ok), null);
  assert.equal(settle(op, offline), 'retry');
  assert.equal(settle(op, { status: 401, error: { message: 'JWT expired' } }), 'retry');
  assert.equal(settle(op, { status: 409, error: { code: '23505', message: 'duplicate' } }), null);
  assert.equal(settle(op, { status: 400, error: { code: '23514', message: 'check' } }), 'rejected');
  const gone = settle(op, { status: 409, error: { code: '23503', message: 'fk', details: 'Key (folder_id)=(f) is not present in table "folders".' } });
  assert.equal(gone.fields.folder_id, null);
});

test('repor por cima dos dados do servidor', () => {
  const data = { folders: [], notes: [], checklist_items: [], headings: [{ id: 'h' }], tasks: [{ id: 't', title: 'velho', heading_id: 'h' }] };
  const next = [upd('tasks', 't', { title: 'novo' }), del('headings', 'h'), ins('tasks', 'u'), ins('tasks', 'u')].reduce(applyOp, data);
  assert.deepEqual(next.tasks.map((t) => [t.id, t.title, t.heading_id]), [['t', 'novo', null], ['u', undefined, undefined]]);
  assert.equal(next.headings.length, 0);
});

test('sem rede, fecha-se a app, e ao abrir com rede segue tudo por ordem', async () => {
  const storage = disk();
  const first = await open(async () => offline, storage);
  first.box.push(ins('folders', 'f'));
  first.box.push(ins('tasks', 't', { folder_id: 'f' }));
  await sleep(20);
  first.box.push(upd('tasks', 't', { title: 'escrito sem rede' }));
  await sleep(20);
  first.stop();
  assert.deepEqual(first.said, ['stuck']);
  assert.equal(storage.ops.length, 2);

  const sent = [];
  const second = await open(async (op) => (sent.push(op), ok), storage);
  await second.box.flush();
  assert.deepEqual(sent.map((o) => o.row), ['f', 't']);
  assert.equal(sent[1].fields.title, 'escrito sem rede');
  assert.deepEqual(storage.ops, []);
  second.stop();
});

test('o que se escreve enquanto um pedido vai a caminho não se perde', async () => {
  const sent = [];
  let answer;
  const storage = disk();
  const { box, stop } = await open((op) => (sent.push(op.fields.title), new Promise((r) => (answer = r))), storage);
  box.push(upd('tasks', 't', { title: 'a' }));
  box.flush();
  await sleep(5);
  box.push(upd('tasks', 't', { title: 'ab' }));
  answer(ok);
  await sleep(450);
  answer(ok);
  await sleep(5);
  assert.deepEqual(sent, ['a', 'ab']);
  assert.deepEqual(storage.ops, []);
  stop();
});

test('uma alteração recusada sai da fila e não prende as outras', async () => {
  const sent = [];
  const { box, stop, said } = await open(async (op) => (sent.push(op.row), op.row === 'mau' ? { status: 400, error: { code: '23514', message: 'recusado' } } : ok), disk());
  box.push(ins('tasks', 'mau'));
  box.push(ins('tasks', 'bom'));
  await sleep(20);
  assert.deepEqual(sent, ['mau', 'bom']);
  assert.deepEqual(said, ['recusado']);
  assert.equal(box.pending().length, 0);
  stop();
});
