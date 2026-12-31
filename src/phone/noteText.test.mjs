// Corre com `npm test`. Os ficheiros importam-se sem extensão, como na app: aqui junta-se ".ts".
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';

registerHooks({
  resolve: (name, context, next) => next(name.startsWith('.') && !/\.\w+$/.test(name) ? `${name}.ts` : name, context),
});
const { adopt, ago, enter, erase, insert, numbers, blockOf, taskLine, toBody, toLines, turn, type } = await import('./noteText.ts');

const no = () => false;
const isTask = (l) => !!blockOf(l).taskId;

test('escrever a sintaxe transforma a linha', () => {
  const lines = toLines('ola');
  const { key } = lines[0];
  const h = type(lines, key, '## No dia');
  assert.equal(toBody(h.lines), '## No dia');
  assert.deepEqual(h.caret, { key, at: 6 });
  assert.equal(type(h.lines, key, 'No dia 3').caret, undefined);
  assert.equal(toBody(type(h.lines, key, 'No dia 3').lines), '## No dia 3');
});

test('Enter parte a linha onde está o cursor', () => {
  const lines = toLines('- pão e leite');
  const e = enter(lines, lines[0].key, 3);
  assert.equal(toBody(e.lines), '- pão\n-  e leite');
  assert.equal(e.caret.key, e.lines[1].key);
  const top = enter(lines, lines[0].key, 0);
  assert.equal(toBody(top.lines), '\n- pão e leite');
  assert.equal(top.caret.key, lines[0].key);
  const empty = toLines('- a\n- ');
  assert.equal(toBody(enter(empty, empty[1].key, 0).lines), '- a\n');
});

test('Enter numa lista numerada continua a contar', () => {
  const lines = toLines('1. um');
  const e = enter(lines, lines[0].key, 2);
  assert.equal(toBody(e.lines), '1. um\n2. ');
  assert.deepEqual(numbers(toLines('5. a\n5. b\ntexto\n1. c').map(blockOf)), [5, 6, 0, 1]);
});

test('apagar no início volta a texto e depois junta à linha de cima', () => {
  const lines = toLines('antes\n- dia');
  const one = erase(lines, lines[1].key, isTask, no);
  assert.equal(toBody(one.lines), 'antes\ndia');
  const two = erase(one.lines, lines[1].key, isTask, no);
  assert.equal(toBody(two.lines), 'antesdia');
  assert.deepEqual(two.caret, { key: lines[0].key, at: 5 });
  assert.equal(erase(two.lines, lines[0].key, isTask, no), null);
});

test('uma tarefa não se junta ao texto', () => {
  const lines = toLines('cima\n- [ ] chaves <!--t:a1-->\n');
  const e = erase(lines, lines[2].key, isTask, no);
  assert.equal(toBody(e.lines), 'cima\n- [ ] chaves <!--t:a1-->');
  assert.deepEqual(e.caret, { key: lines[0].key, at: 4 });
  const text = toLines('- [ ] chaves <!--t:a1-->\ntexto');
  assert.equal(erase(text, text[1].key, isTask, no), null);
});

test('uma linha escondida não se perde ao juntar', () => {
  const lines = toLines('a\n- [ ] lixo <!--t:x-->\nb');
  assert.equal(toBody(erase(lines, lines[2].key, no, isTask).lines), 'ab\n- [ ] lixo <!--t:x-->');
});

test('colar várias linhas lê cada uma', () => {
  const lines = toLines('- a');
  const e = type(lines, lines[0].key, 'a\n## b\nfim');
  assert.equal(toBody(e.lines), '- a\n## b\nfim');
  assert.deepEqual(e.caret, { key: e.lines[2].key, at: 3 });
});

test('os botões mudam a linha e voltam atrás', () => {
  const lines = toLines('Compras');
  const h = turn(lines, lines[0].key, 'h2');
  assert.equal(toBody(h.lines), '## Compras');
  assert.equal(toBody(turn(h.lines, lines[0].key, 'h2').lines), 'Compras');
  assert.equal(toBody(turn(h.lines, lines[0].key, 'bullet').lines), '- Compras');
});

test('uma tarefa nova fica a seguir ao cursor, ou no lugar da linha vazia', () => {
  const task = taskLine({ id: 'a1', title: ' Ler\nos contadores ', is_completed: false });
  assert.equal(task, '- [ ] Ler os contadores <!--t:a1-->');
  const lines = toLines('a\n\nb');
  assert.equal(toBody(insert(lines, lines[0].key, task).lines), `a\n${task}\n\nb`);
  assert.equal(toBody(insert(lines, lines[1].key, task).lines), `a\n${task}\nb`);
  assert.equal(toBody(insert(lines, null, task).lines), `a\n\nb\n${task}`);
  assert.equal(toBody(insert(toLines(''), null, task).lines), task);
});

test('o que muda noutro aparelho não mexe nas linhas que ficaram iguais', () => {
  const lines = toLines('a\nb\nc');
  const next = adopt(lines, 'a\nx\ny\nc');
  assert.equal(toBody(next), 'a\nx\ny\nc');
  assert.equal(next[0], lines[0]);
  assert.equal(next[3], lines[2]);
  assert.equal(toBody(adopt(toLines('a\na'), 'a')), 'a');
  assert.equal(toBody(adopt(toLines('a'), 'a\na\na')), 'a\na\na');
});

test('há quanto tempo', () => {
  const now = new Date(2026, 11, 15, 9, 41);
  const at = (...d) => new Date(2026, 11, ...d).toISOString();
  assert.equal(ago(at(15, 9, 41), now), 'Agora mesmo');
  assert.equal(ago(at(15, 9, 40), now), 'Há 1 minuto');
  assert.equal(ago(at(15, 6, 30), now), 'Há 3 horas');
  assert.equal(ago(at(14, 23, 0), now), 'Ontem');
  assert.equal(ago(at(12, 23, 0), now), 'Há 3 dias');
  assert.equal(ago(new Date(2026, 9, 2).toISOString(), now), '2 out');
});
