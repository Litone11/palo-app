import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

/** O que não tem área (tarefas soltas, projetos fora de uma área) conta como esta. */
export const NO_AREA = 'none';

/**
 * As áreas escondidas no calendário, na semana, no mês e na lista. Guarda-se
 * no aparelho e vale para todas as vistas até se voltar a mostrar.
 */
const key = 'palo.calendar.hiddenAreas';
let hidden: ReadonlySet<string> = new Set();
let loaded = false;
const listeners = new Set<() => void>();

function set(next: ReadonlySet<string>, save = true) {
  hidden = next;
  listeners.forEach((l) => l());
  if (save) AsyncStorage.setItem(key, JSON.stringify([...next])).catch(() => {});
}

function load() {
  if (loaded) return;
  loaded = true;
  AsyncStorage.getItem(key)
    .then((v) => {
      const ids: unknown = v ? JSON.parse(v) : null;
      if (Array.isArray(ids)) set(new Set(ids.filter((id): id is string => typeof id === 'string')), false);
    })
    .catch(() => {});
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};
const current = () => hidden;

export function useHiddenAreas(): ReadonlySet<string> {
  load();
  return useSyncExternalStore(subscribe, current, current);
}

export function toggleArea(id: string) {
  const next = new Set(hidden);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  set(next);
}

export const showAllAreas = () => set(new Set());

/** Nada escondido: o que as vistas sem filtro (o dia) usam. */
export const NOTHING_HIDDEN: ReadonlySet<string> = new Set();
