// Corre com `npm test`. Os ficheiros importam-se sem extensão, como na app: aqui junta-se ".ts".
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';

registerHooks({
  resolve: (name, context, next) => next(name.startsWith('.') && !/\.\w+$/.test(name) ? `${name}.ts` : name, context),
});
const { blank, change, changedFields, changedSteps, compose, dropMarks, fromTask, newFields, readText, shortDay, wentTo, wheels } = await import('./draft.ts');

const now = new Date(2026, 11, 15, 9, 41); // terça
const folders = [{ id: 'c', name: 'Casa' }, { id: 'm', name: 'Mudança de casa' }];
const words = (text) => readText(text, folders, now).marks.map((m) => text.slice(m.start, m.end));
const make = (where, pick, text) => compose(where, pick, text, folders, now);

test('percebe o que se escreve e sabe onde está', () => {
  assert.deepEqual(words('ligar à Ana 18h #casa'), ['18h', '#casa']);
  assert.deepEqual(words('  p1 depois de amanhã às 9:30 pagar'), ['p1', 'depois de amanhã', 'às 9:30']);
  const d = make({ day: '2026-12-15' }, {}, 'ligar à Ana 18h #casa ');
  assert.equal(d.title, 'Ligar à Ana');
  assert.deepEqual([d.day, d.hour, d.folder], ['2026-12-15', '18:00', 'c']);
});

test('a hora escrita não muda o dia já escolhido', () => {
  const d = make({}, { day: '2026-12-20' }, 'jantar 20h');
  assert.deepEqual([d.day, d.hour], ['2026-12-20', '20:00']);
  assert.equal(make({}, {}, 'jantar 20h').day, '2026-12-15');
});

test('escolher nos botões tira do texto o que dizia outra coisa', () => {
  assert.equal(dropMarks('ligar amanhã à Ana 18h', { day: '2026-12-20' }, folders, now), 'ligar à Ana 18h');
  assert.equal(dropMarks('ligar amanhã', { priority: 1 }, folders, now), 'ligar amanhã');
  assert.equal(dropMarks('ioga todas as segundas', { repeat: '' }, folders, now), 'ioga ');
});

test('tirar o dia tira a hora e a repetição; pedir uma delas marca hoje', () => {
  const d = { ...blank, title: 'x', day: '2026-12-16', hour: '10:00', repeat: 'daily' };
  assert.deepEqual(change(d, { day: '' }, now), { ...d, day: '', hour: '', repeat: '' });
  assert.equal(change(blank, { repeat: 'weekly' }, now).day, '2026-12-15');
});

test('os campos de uma tarefa nova', () => {
  const f = newFields(make({}, { notes: ' olá ', repeat: 'weekly' }, 'ioga quinta 18:30 p2'));
  assert.equal(f.when_date, new Date(2026, 11, 17, 18, 30).toISOString());
  assert.deepEqual([f.title, f.notes, f.has_when_time, f.priority], ['Ioga', 'olá', true, 2]);
  assert.deepEqual(f.recurrence, { kind: 'weekly', weekday: 5 });
});

const task = {
  id: 't', title: 'Rever', notes: 'a', when_date: new Date(2026, 11, 15, 10, 5).toISOString(), has_when_time: true, priority: 4,
  recurrence: { kind: 'monthly', day: 31 }, folder_id: 'm', is_completed: false,
};
const items = [
  { id: '2', task_id: 't', title: 'dois', is_done: true, sort_order: 1 },
  { id: '1', task_id: 't', title: 'um', is_done: false, sort_order: 0 },
  { id: '9', task_id: 'outra', title: 'não', is_done: false, sort_order: 0 },
];

test('editar só escreve o que mudou', () => {
  const was = fromTask(task, items);
  assert.deepEqual(changedFields(was, was), {});
  assert.deepEqual(changedFields(was, { ...was, title: '  ' }), {});
  assert.deepEqual(changedFields(was, { ...was, priority: 1 }), { priority: 1 });
  assert.deepEqual(changedFields(was, { ...was, folder: null }), { folder_id: null, heading_id: null });
  // A regra de sempre (dia 31) só muda se se mudar o dia.
  assert.deepEqual(changedFields(was, { ...was, hour: '11:00' }), { when_date: new Date(2026, 11, 15, 11).toISOString(), has_when_time: true, when_bucket: null });
  assert.deepEqual(changedFields(was, { ...was, day: '2026-12-20' }).recurrence, { kind: 'monthly', day: 20 });
});

test('as subtarefas: juntar, mudar e apagar', () => {
  const was = fromTask(task, items).steps;
  assert.deepEqual(was.map((s) => s.title), ['um', 'dois']);
  const got = changedSteps(was, [{ ...was[0], title: '' }, { ...was[1], done: false }, { title: 'três', done: false }, { title: ' ', done: false }]);
  assert.deepEqual(got.removed, ['1']);
  assert.deepEqual(got.changed.map((s) => [s.id, s.done]), [['2', false]]);
  assert.deepEqual(got.added.map((s) => s.title), ['três']);
});

test('o que se diz', () => {
  const d = { ...blank, title: 'Ler' };
  assert.equal(wentTo(d, '', now), 'Ler ficou na Entrada.');
  assert.equal(wentTo({ ...d, folder: 'c' }, '', now), 'Ler ficou sem dia.');
  assert.equal(wentTo({ ...d, day: '2026-12-16', hour: '09:00' }, '', now), 'Ler ficou para amanhã às 09:00.');
  assert.equal(wentTo({ ...d, day: '2026-12-28' }, '', now), 'Ler ficou para segunda, 28 de dezembro.');
  assert.equal(wentTo({ ...d, folder: 'c', day: '2026-12-28' }, 'Casa', now), 'Ler ficou em Casa.');
  assert.deepEqual(['2026-12-15', '2026-12-16', '2026-12-14', '2026-12-17', '2026-12-28', '2027-12-20'].map((k) => shortDay(k, now)), ['Hoje', 'Amanhã', 'Ontem', 'qui 17', '28 dez', '20 dez 2027']);
});

test('as rodas mostram a hora marcada, mesmo fora dos cinco minutos', () => {
  assert.equal(wheels('').h, '10');
  assert.ok(wheels('08:07').minutes.includes('07'));
  assert.equal(wheels('08:10').minutes.length, 12);
});
