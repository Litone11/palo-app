import { useFocusEffect } from 'expo-router';
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';

import type { Task } from '@/lib/types';

/**
 * O estado partilhado à volta das tarefas: qual está aberta, onde cai uma
 * tarefa nova, e quais ficam à vista mesmo depois de deixarem de pertencer à
 * lista (acabou de ser concluída, ou está aberta e mudou de dia).
 */

/** `inline`: abre no sítio, dentro da lista (no telemóvel também), sem a folha que sobe do fundo. */
export type Editing = { id: string; discardIfEmpty?: boolean; inline?: boolean };
type OpenTask = (id: string, options?: { discardIfEmpty?: boolean; inline?: boolean }) => void;

/**
 * Onde se pode largar uma tarefa arrastada: uma lista do sistema ou uma pasta
 * (na sidebar), ou outra secção da página (`zone:`).
 */
export type DropTarget = 'inbox' | 'today' | `folder:${string}` | `zone:${string}`;

export type DropSlot = { zone: DropTarget; index: number; h: number };

/** O menu de uma ou mais tarefas: no ponto do clique direito, ou numa folha no telemóvel. */
export type TaskMenu = { ids: string[]; at: { x: number; y: number } | null; mode?: 'all' | 'when' | 'move' };

type Frame = {
  editing: Editing | null;
  menu: TaskMenu | null;
  openMenu: (m: TaskMenu) => void;
  closeMenu: () => void;
  /** As tarefas selecionadas (teclado, ⌘-clique, toque longo). */
  selection: string[];
  /** No telemóvel, depois de um toque longo: tocar seleciona em vez de abrir. */
  selecting: boolean;
  select: (ids: string[], options?: { selecting?: boolean }) => void;
  clearSelection: () => void;
  /** Por cima de que lista da sidebar está a tarefa arrastada. */
  dropHover: DropTarget | null;
  setDropHover: (t: DropTarget | null) => void;
  /** O lugar que uma secção abre para a tarefa arrastada de outra: antes da linha `index`, com a altura `h`. */
  dropSlot: DropSlot | null;
  setDropSlot: (s: DropSlot | null) => void;
  searchOpen: boolean;
  setSearchOpen: (open: boolean) => void;
  open: OpenTask;
  close: () => void;
  kept: ReadonlySet<string>;
  linger: (id: string) => void;
  defaults: Partial<Task>;
  setDefaults: (d: Partial<Task>) => void;
};

const FrameContext = createContext<Frame>({
  editing: null,
  menu: null,
  openMenu: () => {},
  closeMenu: () => {},
  selection: [],
  selecting: false,
  select: () => {},
  clearSelection: () => {},
  dropHover: null,
  setDropHover: () => {},
  dropSlot: null,
  setDropSlot: () => {},
  searchOpen: false,
  setSearchOpen: () => {},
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
  const [selection, setSelection] = useState<string[]>([]);
  const [selecting, setSelecting] = useState(false);
  const [dropHover, setDropHoverState] = useState<DropTarget | null>(null);
  const [dropSlot, setDropSlotState] = useState<DropSlot | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [menu, setMenu] = useState<TaskMenu | null>(null);
  const closeMenu = useCallback(() => setMenu(null), []);
  const select = useCallback((ids: string[], options?: { selecting?: boolean }) => {
    setSelection(ids);
    if (options?.selecting !== undefined) setSelecting(options.selecting);
  }, []);
  const clearSelection = useCallback(() => {
    setSelection([]);
    setSelecting(false);
  }, []);
  const setDropHover = useCallback((t: DropTarget | null) => setDropHoverState((cur) => (cur === t ? cur : t)), []);
  const setDropSlot = useCallback(
    (s: DropSlot | null) => setDropSlotState((cur) => (cur === s || (cur && s && cur.zone === s.zone && cur.index === s.index && cur.h === s.h) ? cur : s)),
    [],
  );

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
    return { editing, menu, openMenu: setMenu, closeMenu, open, close, kept, linger, defaults, setDefaults, selection, selecting, select, clearSelection, dropHover, setDropHover, dropSlot, setDropSlot, searchOpen, setSearchOpen };
  }, [editing, menu, closeMenu, open, close, lingering, linger, defaults, setDefaults, selection, selecting, select, clearSelection, dropHover, setDropHover, dropSlot, setDropSlot, searchOpen]);

  return <FrameContext.Provider value={value}>{children}</FrameContext.Provider>;
}

export const useFrame = () => useContext(FrameContext);

/** Qualquer ecrã abre o editor de uma tarefa através disto. */
export const useOpenTask = () => useContext(FrameContext).open;

/**
 * O ecrã à frente diz onde cai uma tarefa criada pelo botão + (a pasta dele,
 * hoje). Vale enquanto o ecrã estiver focado; ao sair, volta a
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
