import assert from 'node:assert/strict';
import { test } from 'node:test';

import { allRows, PAGE } from './allRows.ts';

const row = (n) => ({ id: String(n).padStart(6, '0'), created_at: `2026-01-01T00:00:00.${String(999999 - n).padStart(6, '0')}Z` });
const server = (count, failAt = Infinity) => {
  const rows = Array.from({ length: count }, (_, i) => row(i));
  const asked = [];
  const page = async (after) => {
    asked.push(after);
    if (asked.length >= failAt) return { data: null, error: { message: 'Failed to fetch' }, status: 0 };
    return { data: rows.filter((r) => after === null || r.id > after).slice(0, PAGE), error: null, status: 200 };
  };
  return { page, asked };
};

test('uma tabela pequena vem num só pedido', async () => {
  const { page, asked } = server(3);
  assert.equal((await allRows(page)).data.length, 3);
  assert.deepEqual(asked, [null]);
});

test('acima do limite vêm todas, sem repetir, por ordem de criação', async () => {
  for (const count of [PAGE, PAGE + 1, PAGE * 2 + 500]) {
    const { data } = await allRows(server(count).page);
    assert.equal(new Set(data.map((r) => r.id)).size, count);
    assert.equal(data.length, count);
    assert.equal(data[0].id, row(count - 1).id);
  }
});

test('se uma página falha, não se devolve metade', async () => {
  const res = await allRows(server(PAGE * 2, 2).page);
  assert.equal(res.data, null);
  assert.equal(res.status, 0);
  assert.ok(res.error);
});
