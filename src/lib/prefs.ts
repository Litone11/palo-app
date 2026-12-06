import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

/** Como se ordenam as áreas e os projetos na sidebar: à mão (arrastar) ou pelo nome. */
export type ListOrder = 'manual' | 'alpha';

const key = 'palo.listOrder';
let listOrder: ListOrder = 'manual';
const listeners = new Set<() => void>();

AsyncStorage.getItem(key)
  .then((v) => {
    if (v === 'manual' || v === 'alpha') {
      listOrder = v;
      listeners.forEach((l) => l());
    }
  })
  .catch(() => {});

export function setListOrder(v: ListOrder) {
  listOrder = v;
  listeners.forEach((l) => l());
  AsyncStorage.setItem(key, v).catch(() => {});
}

export function useListOrder(): ListOrder {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => listOrder,
    () => listOrder,
  );
}
