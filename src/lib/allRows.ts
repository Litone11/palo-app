/** O Supabase não devolve mais do que isto por pedido, e corta o resto sem avisar. */
export const PAGE = 1000;

type Row = { id: string; created_at: string };
type Page<E> = { data: Row[] | null; error: E | null; status: number };

/**
 * Uma tabela inteira, página a página. Cada pedido continua depois do último
 * `id` que chegou, e não a partir de uma posição: assim, o que se cria ou apaga
 * a meio não faz saltar nem repetir linhas. Uma página que falhe falha tudo,
 * para nunca se tomar metade dos dados pelos dados todos.
 */
export async function allRows<E>(page: (after: string | null) => PromiseLike<Page<E>>): Promise<Page<E>> {
  const rows: Row[] = [];
  for (;;) {
    const res = await page(rows.at(-1)?.id ?? null);
    if (res.error) return { ...res, data: null };
    const got = res.data ?? [];
    rows.push(...got);
    if (got.length < PAGE) return { ...res, data: rows.sort((a, b) => a.created_at.localeCompare(b.created_at)) };
  }
}
