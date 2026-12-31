import { live, noteTitle, type Data } from './store';
import { ParaCategory, type Folder, type Note, type Task } from './types';

// ── Procurar sem ligar a acentos nem a maiúsculas ───────────────────────────

/** "Divisão" → "divisao". */
export const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/**
 * O mesmo, mas letra a letra e com o mesmo comprimento do original, para se
 * poder pintar a parte encontrada no texto como ele está escrito.
 */
function foldKeep(s: string) {
  let out = '';
  for (const ch of s) {
    const f = fold(ch);
    out += f.length === ch.length ? f : ch;
  }
  return out;
}

/** Os pedaços de `text` que batem com alguma das palavras. */
export function ranges(text: string, words: string[]): [number, number][] {
  const hay = foldKeep(text);
  const found: [number, number][] = [];
  for (const w of words) {
    let i = hay.indexOf(w);
    while (i !== -1) {
      found.push([i, i + w.length]);
      i = hay.indexOf(w, i + w.length);
    }
  }
  found.sort((a, b) => a[0] - b[0]);
  const merged: [number, number][] = [];
  for (const r of found) {
    const last = merged[merged.length - 1];
    if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]);
    else merged.push([...r]);
  }
  return merged;
}

/** O texto de uma nota sem a sintaxe de markdown: títulos, listas, caixas, negrito. */
export const plain = (md: string) =>
  md
    .split('\n')
    .map((l) => l.replace(/^\s*(#{1,6}\s+|[-*+]\s+\[[ xX]\]\s*|[-*+]\s+|\d+\.\s+|>\s*)/, '').replace(/(\*\*|__|`|~~)/g, ''))
    .join('\n')
    .trim();

/** Um bocado de texto à volta da primeira palavra encontrada. */
export function excerpt(text: string, words: string[], room = 48) {
  const flat = text.replace(/\s+/g, ' ').trim();
  const hay = foldKeep(flat);
  const at = Math.min(...words.map((w) => hay.indexOf(w)).filter((i) => i >= 0));
  if (!Number.isFinite(at)) return flat.slice(0, room * 2);
  const start = Math.max(0, at - room);
  const end = Math.min(flat.length, at + room * 2);
  return `${start > 0 ? '…' : ''}${flat.slice(start, end).trim()}${end < flat.length ? '…' : ''}`;
}

// ── Resultados ──────────────────────────────────────────────────────────────

export type Kind = 'task' | 'folder' | 'note';
export type Hit =
  | { kind: 'task'; task: Task; score: number; where?: { label: string; text: string } }
  | { kind: 'folder'; folder: Folder; score: number; where?: { label: string; text: string } }
  | { kind: 'note'; note: Note; score: number; where?: { label: string; text: string } };


/**
 * Quão bem um campo bate: 0 se o título começa pela pesquisa, 1 se a tem, 2 se
 * todas as palavras estão no título, 3 se só noutro sítio. -1: não bate.
 */
function scoreTitle(title: string, q: string, words: string[]) {
  const t = fold(title);
  if (t.startsWith(q)) return 0;
  if (t.includes(q)) return 1;
  if (words.every((w) => t.includes(w))) return 2;
  return -1;
}
const hasAll = (text: string, words: string[]) => {
  const t = fold(text);
  return words.every((w) => t.includes(w));
};

export function search(data: Data, query: string, includeDone: boolean): Hit[] {
  const q = fold(query.trim()).replace(/\s+/g, ' ');
  const words = q.split(' ').filter(Boolean);
  if (!words.length) return [];
  const hits: Hit[] = [];

  for (const folder of live(data.folders)) {
    if (folder.category === ParaCategory.Resources) continue;
    if (folder.completed_at && !includeDone) continue;
    const s = scoreTitle(folder.name, q, words);
    if (s >= 0) hits.push({ kind: 'folder', folder, score: s });
    else if (folder.notes && hasAll(folder.notes, words)) hits.push({ kind: 'folder', folder, score: 3, where: { label: 'Na descrição', text: folder.notes } });
  }

  for (const task of data.tasks) {
    if (task.deleted_at || (task.is_completed && !includeDone)) continue;
    const s = scoreTitle(task.title, q, words);
    if (s >= 0) {
      hits.push({ kind: 'task', task, score: s });
      continue;
    }
    if (task.notes && hasAll(task.notes, words)) {
      hits.push({ kind: 'task', task, score: 3, where: { label: 'Nas notas', text: task.notes } });
      continue;
    }
    const step = data.checklist_items.find((i) => i.task_id === task.id && hasAll(i.title, words));
    if (step) hits.push({ kind: 'task', task, score: 3, where: { label: 'Num passo', text: step.title } });
  }

  for (const note of live(data.notes)) {
    const s = scoreTitle(noteTitle(note), q, words);
    if (s >= 0) hits.push({ kind: 'note', note, score: s });
    else if (hasAll(note.body, words)) hits.push({ kind: 'note', note, score: 3, where: { label: 'No texto', text: plain(note.body) } });
  }

  const done = (h: Hit) => (h.kind === 'task' ? h.task.is_completed : h.kind === 'folder' ? !!h.folder.completed_at : false);
  const updated = (h: Hit) => (h.kind === 'task' ? h.task.updated_at : h.kind === 'folder' ? h.folder.updated_at : h.note.updated_at);
  return hits.sort((a, b) => a.score - b.score || Number(done(a)) - Number(done(b)) || updated(b).localeCompare(updated(a)));
}

export const hitKey = (h: Hit) => (h.kind === 'task' ? h.task.id : h.kind === 'folder' ? h.folder.id : h.note.id);
