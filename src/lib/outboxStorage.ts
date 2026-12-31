import AsyncStorage from '@react-native-async-storage/async-storage';

import type { Op, OutboxStorage } from './outbox';
import { newId } from './uuid';

/** Esta janela, enquanto estiver aberta. */
const instance = newId();

/**
 * Fica com um nome só para esta janela (Web Locks), e devolve como o largar;
 * `null` se outra janela o tiver. O browser larga-o sozinho quando ela fecha.
 * Onde isto não existe (na app nativa há uma janela só), dá sempre.
 */
function claim(name: string): Promise<(() => void) | null> {
  return new Promise((resolve) => {
    const locks = (globalThis as { navigator?: { locks?: LockManager } }).navigator?.locks;
    if (!locks) return resolve(() => {});
    locks
      .request(name, { ifAvailable: true }, (lock) => {
        if (!lock) return resolve(null);
        return new Promise<void>((free) => resolve(free));
      })
      .catch(() => resolve(() => {}));
  });
}

const parse = (raw: string | null): Op[] => {
  try {
    return raw ? (JSON.parse(raw) as Op[]) : [];
  } catch {
    return [];
  }
};

/**
 * Onde a fila fica guardada. Cada janela tem a sua, para duas abertas ao mesmo
 * tempo não escreverem por cima uma da outra; a que fechou com alterações por
 * enviar deixa-as à próxima que abrir.
 */
export function outboxStorage(userId: string): OutboxStorage {
  const prefix = `palo.outbox.v1.${userId}.`;
  const own = prefix + instance;
  let first = true;
  // Uma escrita de cada vez, para a última ser mesmo a que fica.
  let writing: Promise<unknown> = Promise.resolve();

  return {
    async load() {
      const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(prefix));
      const ops: Op[] = [];
      const adopted: { key: string; free: () => void }[] = [];
      if (first) {
        first = false;
        await claim(own);
        ops.push(...parse(await AsyncStorage.getItem(own)));
      }
      for (const key of keys) {
        if (key === own) continue;
        const free = await claim(key);
        if (!free) continue;
        ops.push(...parse(await AsyncStorage.getItem(key)));
        adopted.push({ key, free });
      }
      return {
        // Pela ordem em que estavam: uma pasta tem de ir antes das tarefas dela.
        ops,
        release: async () => {
          for (const { key, free } of adopted) {
            await AsyncStorage.removeItem(key).catch(() => {});
            free();
          }
        },
      };
    },
    save(ops) {
      const text = JSON.stringify(ops);
      const write = writing.then(() => (ops.length ? AsyncStorage.setItem(own, text) : AsyncStorage.removeItem(own))).catch(() => {});
      writing = write;
      return write;
    },
  };
}
