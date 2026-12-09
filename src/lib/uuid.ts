import { randomUUID } from 'expo-crypto';

/**
 * Um id novo (UUID v4). Na web, `crypto.randomUUID` só existe em páginas
 * seguras (https ou localhost): aberta pelo endereço da rede de casa
 * (http://192.168…), como no iPhone, falhava e não se criava nada. Aí faz-se
 * à mão com `getRandomValues`, que existe sempre.
 */
export function newId(): string {
  const c = (globalThis as { crypto?: Crypto }).crypto;
  if (!c || typeof c.randomUUID === 'function' || typeof c.getRandomValues !== 'function') return randomUUID();
  const b = c.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
