import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

/** O que se abriu há pouco, para a pesquisa sem texto: tarefas, pastas e notas. */
export type Recent = { kind: 'task' | 'folder' | 'note'; id: string };

const key = 'palo.recent';
const max = 8;
let recent: Recent[] = [];
const listeners = new Set<() => void>();

AsyncStorage.getItem(key)
  .then((v) => {
    const parsed = v ? (JSON.parse(v) as Recent[]) : [];
    if (Array.isArray(parsed)) {
      recent = parsed.filter((r) => r && typeof r.id === 'string');
      listeners.forEach((l) => l());
    }
  })
  .catch(() => {});

export function rememberRecent(item: Recent) {
  if (recent[0]?.kind === item.kind && recent[0]?.id === item.id) return;
  recent = [item, ...recent.filter((r) => !(r.kind === item.kind && r.id === item.id))].slice(0, max);
  listeners.forEach((l) => l());
  AsyncStorage.setItem(key, JSON.stringify(recent)).catch(() => {});
}

export function useRecent(): Recent[] {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => recent,
    () => recent,
  );
}
