// Corre com `npm test`. Os ficheiros importam-se sem extensão, como na app: aqui junta-se ".ts".
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';

registerHooks({
  resolve: (name, context, next) => next(name.startsWith('.') && !/\.\w+$/.test(name) ? `${name}.ts` : name, context),
});
const { move, placeIn, stretches, weekName } = await import('./year.ts');
const { dayDate, dayKey } = await import('./draft.ts');

const next = (key) => {
  const d = dayDate(key);
  return dayKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1));
};

test('o ano em pedaços cada vez maiores', () => {
  const list = stretches('2026-12-15', () => true);
  assert.deepEqual(list.slice(0, 2).map((s) => [s.big, s.small]), [['16', 'amanhã'], ['17', 'quinta']]);
  assert.deepEqual(list.slice(7, 11).map((s) => [s.big, s.small]), [['23–29', 'dez'], ['30–5', 'dez–jan'], ['6–12', 'jan'], ['13–31', 'jan']]);
  assert.deepEqual(list.slice(11).map((s) => s.big), ['fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez', '2028']);
  assert.equal(list[11].small, '2027');
});

test('seja que dia for, não fica nenhum dia de fora nem repetido', () => {
  for (let d = new Date(2026, 0, 1); d.getFullYear() < 2029; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) {
    for (const busy of [true, false]) {
      const list = stretches(dayKey(d), () => busy);
      let at = next(dayKey(d));
      for (const s of list) {
        assert.equal(s.from, at, `${dayKey(d)}: ${s.big}`);
        assert.ok(s.to >= s.from);
        if (s.kind !== 'after') at = next(s.to);
      }
      assert.equal(list.at(-1).to, '9999-12-31');
      assert.equal(new Set(list.map((s) => s.key)).size, list.length);
    }
  }
});

test('os meses vazios seguidos juntam-se, sem passar de um ano para o outro', () => {
  const april = (from, to) => from <= '2027-04-10' && to >= '2027-04-10';
  assert.deepEqual(stretches('2026-12-15', april).slice(11).map((s) => s.big), ['fev–mar', 'abr', 'mai–dez', '2028']);
  const names = stretches('2026-06-15', () => false).filter((s) => s.kind === 'month').map((s) => [s.big, s.small]);
  assert.deepEqual(names, [['ago–dez', ''], ['jan–dez', '2027']]);
});

test('diz onde calha dentro do pedaço', () => {
  const list = stretches('2026-12-15', () => true);
  assert.equal(placeIn(list[7], '2026-12-23'), 'qua 23');
  assert.equal(placeIn(list[11], '2027-02-09'), 'dia 9');
  assert.equal(placeIn(list.at(-1), '2028-03-09'), 'março');
  assert.equal(placeIn(list.at(-1), '2030-03-09'), 'mar 2030');
});

test('o diário anda de semana em semana e de mês em mês', () => {
  const now = dayDate('2026-12-15');
  assert.equal(weekName(now), '14 a 20 de dezembro');
  assert.equal(weekName(dayDate('2026-12-31')), '28 dez a 3 jan');
  assert.equal(dayKey(move(now, 1, 'week', now)), '2026-12-21');
  assert.equal(dayKey(move(dayDate('2026-12-21'), -1, 'week', now)), '2026-12-15');
  assert.equal(dayKey(move(dayDate('2026-12-31'), 1, 'month', now)), '2027-01-01');
  assert.equal(dayKey(move(dayDate('2027-01-31'), -1, 'month', now)), '2026-12-15');
});
