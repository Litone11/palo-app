import { useFocusEffect } from 'expo-router';
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';

import type { Task } from '@/lib/types';

/**
 * O estado partilhado à volta das tarefas: qual está aberta, onde cai uma
 * tarefa nova, e quais ficam à vista mesmo depois de deixarem de pertencer à
 * lista (acabou de ser concluída, ou está aberta e mudou de dia).
 */

export type Editing = { id: string; discardIfEmpty?: boolean };
type OpenTask = (id: string, options?: { discardIfEmpty?: boolean }) => void;

type Frame = {
  editing: Editing | null;
  open: OpenTask;
  close: () => void;
  kept: ReadonlySet<string>;
  linger: (id: string) => void;
  defaults: Partial<Task>;
  setDefaults: (d: Partial<Task>) => void;
};

const FrameContext = createContext<Frame>({
  editing: null,
  open: () => {},
  close: () => {},
  kept: new Set(),
  linger: () => {},
  defaults: {},
  setDefaults: () => {},
});

/** Quanto tempo uma tarefa concluída fica riscada na lista antes de sair. */
const LINGER_MS = 1100;

export function FrameProvider({ children }: { children: ReactNode }) {
  const [editing, setEditing] = useState<Editing | null>(null);
  const [lingering, setLingering] = useState<string[]>([]);
  const [defaults, setDefaultsState] = useState<Partial<Task>>({});

  const open = useCallback<OpenTask>((id, options) => setEditing({ id, ...options }), []);
  const close = useCallback(() => setEditing(null), []);
  const linger = useCallback((id: string) => {
    setLingering((l) => [...l, id]);
    setTimeout(() => setLingering((l) => l.filter((x) => x !== id)), LINGER_MS);
  }, []);
  const setDefaults = useCallback((d: Partial<Task>) => {
    setDefaultsState((current) => (JSON.stringify(current) === JSON.stringify(d) ? current : d));
  }, []);

  const value = useMemo<Frame>(() => {
    const kept = new Set(lingering);
    if (editing) kept.add(editing.id);
    return { editing, open, close, kept, linger, defaults, setDefaults };
  }, [editing, open, close, lingering, linger, defaults, setDefaults]);

  return <FrameContext.Provider value={value}>{children}</FrameContext.Provider>;
}

export const useFrame = () => useContext(FrameContext);

/** Qualquer ecrã abre o editor de uma tarefa através disto. */
export const useOpenTask = () => useContext(FrameContext).open;

/**
 * O ecrã à frente diz onde cai uma tarefa criada pelo botão + (a pasta dele,
 * hoje, algum dia). Vale enquanto o ecrã estiver focado; ao sair, volta a
 * não haver nada (a tarefa vai para a Entrada).
 */
export function useCapture(defaults: Partial<Task>) {
  const { setDefaults } = useContext(FrameContext);
  const key = JSON.stringify(defaults);
  useFocusEffect(
    useCallback(() => {
      setDefaults(JSON.parse(key));
      return () => setDefaults({});
    }, [key, setDefaults]),
  );
}
