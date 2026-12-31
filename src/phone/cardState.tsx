import { useFocusEffect } from 'expo-router';
import { createContext, useCallback, useContext, useEffect, useEffectEvent, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState, BackHandler } from 'react-native';

import { startOfDay } from '@/lib/dates';
import { live, useStore } from '@/lib/store';
import type { Folder, Task } from '@/lib/types';

import { blank, change, changedFields, changedSteps, clean, compose, dayDate, dropMarks, fromTask, newFields, wentTo, wheels, type Draft } from './draft';
import { useSay } from './toast';

export type Menu = '' | 'day' | 'hour' | 'priority' | 'repeat' | 'folder';

type Open = {
  /** A tarefa que se edita; vazio é uma nova. */
  id: string;
  /** Como estava quando se abriu, e como está agora. Só conta ao editar. */
  was: Draft;
  draft: Draft;
  /** Só ao criar: o que o sítio já sabe, o que se escolheu nos botões e o que se escreveu. */
  where: Partial<Draft>;
  pick: Partial<Draft>;
  text: string;
  menu: Menu;
  /** O mês à vista ao escolher o dia. */
  month: Date;
  /** A subtarefa que ainda se está a escrever. */
  step: string;
  /** A nota onde a tarefa vai ficar. */
  note: InNote | null;
};

/** Uma tarefa que se mete numa nota: nova, ou uma das que já existem e ainda não estão lá. */
export type InNote = { id: string; taken: string[]; put: (task: Task) => void; /** Abre logo com sugestões. */ existing?: boolean };

/** `menu` é o que já abre à vista, `byPlace` diz o projeto em vez do dia, e `plus` faz outra coisa em vez da tarefa. */
export type PlaceMore = { menu?: Menu; byPlace?: boolean; plus?: () => void };
/** O ecrã à vista: o que uma tarefa nova herda dele, e se uma tarefa se vê lá. */
type Place = PlaceMore & { where: Partial<Draft>; shows: (d: Draft) => boolean };

type Card = {
  open: Open | null;
  /** A tarefa do cartão, tal como vai ficar. */
  draft: Draft;
  folders: Folder[];
  /** Muda quando o cursor deve voltar ao título. */
  focus: number;
  start: (where?: Partial<Draft>, note?: InNote) => void;
  /** O botão "+" da barra. */
  plus: () => void;
  /** Mete na nota uma tarefa que já existe, em vez de criar outra igual. */
  link: (task: Task) => void;
  edit: (id: string) => void;
  type: (text: string) => void;
  put: (patch: Partial<Draft>, keepMenu?: boolean) => void;
  turn: (wheel: 'h' | 'm', value: string) => void;
  toggleMenu: (menu: Menu) => void;
  setMonth: (month: Date) => void;
  setStep: (step: string) => void;
  addStep: () => void;
  save: () => void;
  remove: () => void;
  leave: () => void;
  setPlace: (place: Place) => void;
};

const CardContext = createContext<Card | null>(null);
export const useCard = () => useContext(CardContext)!;

/** Cada ecrã diz o que é: o cartão está sempre no mesmo sítio, mas a tarefa nova nasce onde se está. */
export function usePlace(where: Partial<Draft>, shows: (d: Draft) => boolean, more?: PlaceMore) {
  const { setPlace } = useCard();
  useFocusEffect(useCallback(() => setPlace({ ...more, where, shows }), [setPlace, where, shows, more]));
}

const draftOf = (o: Open, folders: Folder[]) => (o.id ? o.draft : compose(o.where, o.pick, o.text, folders));
const fresh = { menu: '' as Menu, step: '', text: '', pick: {}, was: blank, draft: blank, where: {}, id: '', note: null };
const withStep = (d: Draft, step: string): Draft => (step.trim() ? { ...d, steps: [...d.steps, { title: step.trim(), done: false }] } : d);

/** Muda a tarefa do cartão, seja nova ou já existente. */
function patched(o: Open, patch: Partial<Draft>, folders: Folder[]): Open {
  if (o.id) return { ...o, draft: change(o.draft, patch) };
  const p = clean(patch);
  return { ...o, text: dropMarks(o.text, p, folders), pick: { ...o.pick, ...p } };
}

export function CardProvider({ children }: { children: ReactNode }) {
  const store = useStore();
  const say = useSay();
  const [open, setOpen] = useState<Open | null>(null);
  const [focus, setFocus] = useState(0);
  const place = useRef<Place>({ where: {}, shows: () => true });
  const folders = useMemo(() => live(store.folders).filter((f) => !f.completed_at), [store.folders]);
  const draft = useMemo(() => (open ? draftOf(open, folders) : blank), [open, folders]);

  const setPlace = useCallback((next: Place) => {
    place.current = next;
  }, []);

  const tell = (d: Draft) => {
    if (place.current.shows(d)) return;
    say(wentTo(d, place.current.byPlace ? folders.find((f) => f.id === d.folder)?.name : ''));
  };

  /** Guarda a tarefa nova, se tiver nome. */
  const create = (o: Open): boolean => {
    const d = withStep(draft, o.step);
    if (!d.title) return false;
    const task = store.addTask({ ...newFields(d), note_id: o.note?.id ?? null });
    o.note?.put(task);
    d.steps
      .filter((s) => s.title.trim())
      .forEach((s, i) => store.addChecklistItem(task.id, s.title.trim(), { sort_order: i, is_done: s.done }));
    tell(d);
    return true;
  };

  /** Escreve o que mudou na tarefa aberta, e devolve-a como ficou. */
  const commit = (o: Open): Draft => {
    const now = withStep(o.draft, o.step);
    const task = store.tasks.find((t) => t.id === o.id);
    if (!task) return now;
    const fields = changedFields(o.was, now);
    if (Object.keys(fields).length) store.updateTask(o.id, fields);
    const steps = changedSteps(o.was.steps, now.steps);
    for (const id of steps.removed) store.deleteChecklistItem(id);
    for (const s of steps.changed) store.updateChecklistItem(s.id, { title: s.title.trim(), is_done: s.done });
    const last = store.checklist_items.reduce((max, i) => (i.task_id === o.id ? Math.max(max, i.sort_order) : max), -1);
    const added = steps.added.map((s, i) => store.addChecklistItem(o.id, s.title.trim(), { sort_order: last + 1 + i, is_done: s.done }));
    if (now.done !== task.is_completed && now.done !== o.was.done) store.toggleTask({ ...task, ...fields });
    let n = 0;
    return {
      ...now,
      title: now.title.trim() || o.was.title,
      steps: now.steps.filter((s) => s.title.trim()).map((s) => (s.id ? s : { ...s, id: added[n++].id })),
    };
  };

  /** Fechar guarda sempre; só não fica uma tarefa nova sem nome. */
  const finish = () => {
    if (!open) return;
    if (!open.id) create(open);
    else tell(commit(open));
  };
  const leave = () => {
    finish();
    setOpen(null);
  };

  // O telemóvel pode fechar a app a qualquer momento: o que se editou fica escrito ao sair dela.
  const onBackground = useEffectEvent(() => {
    if (!open?.id) return;
    const now = commit(open);
    setOpen({ ...open, was: now, draft: now, step: '' });
  });
  const onBack = useEffectEvent(() => {
    if (!open) return false;
    leave();
    return true;
  });
  useEffect(() => {
    const app = AppState.addEventListener('change', (state) => {
      if (state === 'background') onBackground();
    });
    const back = BackHandler.addEventListener('hardwareBackPress', () => onBack());
    return () => {
      app.remove();
      back.remove();
    };
  }, []);

  const card: Card = {
    open,
    draft,
    folders,
    focus,
    setPlace,
    leave,
    start: (where, note) => {
      finish();
      setOpen({ ...fresh, where: where ?? place.current.where, note: note ?? null, month: startOfDay(new Date()) });
    },
    plus: () => {
      const { where, menu = '', plus } = place.current;
      if (plus) return plus();
      setOpen({ ...fresh, where, menu, month: startOfDay(new Date()) });
    },
    link: (task) => {
      open?.note?.put(task);
      setOpen(null);
    },
    edit: (id) => {
      const task = store.tasks.find((t) => t.id === id);
      if (!task) return;
      finish();
      const now = fromTask(task, store.checklist_items);
      setOpen({ ...fresh, id, was: now, draft: now, month: startOfDay(new Date()) });
    },
    type: (text) => setOpen((o) => o && (o.id ? { ...o, draft: { ...o.draft, title: text } } : { ...o, text })),
    put: (patch, keepMenu) => setOpen((o) => o && { ...patched(o, patch, folders), menu: keepMenu ? o.menu : '' }),
    turn: (wheel, value) =>
      setOpen((o) => {
        if (!o || o.menu !== 'hour') return o;
        const w = wheels(draftOf(o, folders).hour);
        return patched(o, { hour: wheel === 'h' ? `${value}:${w.m}` : `${w.h}:${value}` }, folders);
      }),
    toggleMenu: (menu) =>
      setOpen((o) => {
        if (!o) return o;
        if (o.menu === menu) return { ...o, menu: '' };
        const d = draftOf(o, folders);
        // Abrir a hora já marca uma, para as rodas terem onde parar; "Sem hora" tira-a.
        const next = menu === 'hour' && !d.hour ? patched(o, { hour: '10:00' }, folders) : o;
        return { ...next, menu, month: d.day ? dayDate(d.day) : startOfDay(new Date()) };
      }),
    setMonth: (month) => setOpen((o) => o && { ...o, month }),
    setStep: (step) => setOpen((o) => o && { ...o, step }),
    addStep: () => setOpen((o) => o && { ...patched(o, { steps: withStep(draftOf(o, folders), o.step).steps }, folders), step: '' }),
    save: () => {
      if (!open || open.id) return leave();
      if (!create(open)) return setOpen(null);
      // Fica pronto para a próxima; nas listas, no mesmo projeto.
      setOpen({ ...open, where: place.current.byPlace ? { ...open.where, folder: draft.folder } : open.where, text: '', pick: {}, menu: '', step: '' });
      setFocus((n) => n + 1);
    },
    remove: () => {
      if (!open?.id) return;
      const { id } = open;
      setOpen(null);
      store.trash('tasks', id);
      say('Tarefa apagada', () => store.restore('tasks', id));
    },
  };
  return <CardContext.Provider value={card}>{children}</CardContext.Provider>;
}
