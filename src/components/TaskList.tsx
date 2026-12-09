import { memo, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, View, type GestureResponderEvent, type LayoutChangeEvent } from 'react-native';
import { GestureDetector, useCompetingGestures, useLongPressGesture, usePanGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';

import { areaOf } from '@/lib/folders';
import { haptic } from '@/lib/haptics';
import { useStore } from '@/lib/store';
import { useTaskActions } from '@/lib/taskActions';
import { useTaskNotes } from '@/lib/taskNotes';
import { webData } from '@/lib/web';
import type { Note, Task } from '@/lib/types';
import { spring, timing } from '@/theme/motion';
import { elevation, radius } from '@/theme/tokens';
import { useColors } from '@/theme/theme';
import { Icon, SectionHeader, Text, useIsWide } from '@/ui';

import { useFrame, type DropSlot, type DropTarget } from './editing';
import { TaskRow, type RowContext, type RowHandlers } from './tasks';

// Uma linha que entra abre-se a partir de zero; uma que sai fecha-se até zero.
// As de baixo seguem a altura, sem animação própria: é o que as mantém no
// sítio certo em todos os frames (o LinearTransition, na web, esticava-as).
const COLLAPSE_MS = 220;

/**
 * Acima disto, uma mudança é uma lista nova (outro filtro, outra pasta) e não
 * se anima linha a linha.
 */
const BULK = 12;

type Shown = {
  sig: string;
  /** A ordem mostrada da última vez, incluindo as linhas a sair. */
  order: string[];
  byId: Map<string, Task>;
  /** As linhas que já saíram dos dados mas ainda se estão a fechar, e onde estavam. */
  gone: Map<string, { task: Task; at: number }>;
  /** As que acabaram de chegar: abrem-se ao montar. */
  fresh: Set<string>;
};

/**
 * O alvo por baixo do ponteiro, durante um arrasto (só na web): uma lista da
 * sidebar ou outra secção da página. A linha arrastada, que vai debaixo do
 * rato, não conta.
 */
function dropTargetAt(x: number, y: number, dragged: string): DropTarget | null {
  if (Platform.OS !== 'web') return null;
  for (const el of document.elementsFromPoint(x, y)) {
    if ((el as HTMLElement).closest?.(`[data-task-id="${dragged}"]`)) continue;
    const target = (el as HTMLElement).closest?.('[data-drop]')?.getAttribute('data-drop');
    if (target) return target as DropTarget;
  }
  // Entre duas secções não há caixa nenhuma: conta a mais próxima, para que
  // não haja uma faixa morta onde a tarefa não vai para lado nenhum.
  let best: DropTarget | null = null;
  let gap = 32;
  for (const el of document.querySelectorAll('[data-drop^="zone:"]')) {
    const r = el.getBoundingClientRect();
    if (x < r.left || x > r.right) continue;
    const d = y < r.top ? r.top - y : y > r.bottom ? y - r.bottom : 0;
    if (d < gap) {
      gap = d;
      best = el.getAttribute('data-drop') as DropTarget;
    }
  }
  return best;
}

/**
 * O que cada secção com `zone` muda numa tarefa que lá se larga (a secção do
 * projeto, hoje ou esta noite). Uma secção não conhece as outras: lê daqui.
 */
const zones = new Map<string, Partial<Task>>();

/**
 * As linhas da secção por cima da qual vai a tarefa arrastada, medidas quando
 * lá se entra: o meio de cada uma, a contar do topo da secção. Medidas depois,
 * já estariam afastadas para abrir o lugar, e o lugar saltava.
 */
let zoneRows: { zone: DropTarget; rows: { id: string; mid: number }[] } | null = null;

function zoneBox(zone: DropTarget) {
  return Platform.OS === 'web' ? document.querySelector(`[data-drop="${zone}"]`) : null;
}

/** Antes de que linha da secção `zone` entra a tarefa, com o ponteiro em `y`. */
function slotIn(zone: DropTarget, dragged: string, y: number): number | null {
  const box = zoneBox(zone);
  if (!box) return null;
  const top = box.getBoundingClientRect().top;
  if (zoneRows?.zone !== zone) {
    zoneRows = {
      zone,
      rows: [...box.querySelectorAll('[data-task-id]')]
        .filter((el) => el.getAttribute('data-task-id') !== dragged)
        .map((el) => {
          const r = el.getBoundingClientRect();
          return { id: el.getAttribute('data-task-id')!, mid: r.top - top + r.height / 2 };
        }),
    };
  }
  return zoneRows.rows.filter((r) => r.mid < y - top).length;
}

/**
 * As tarefas que acabaram de mudar de secção: não se fecham na de onde saíram
 * nem se abrem na nova — o lugar já lá estava aberto.
 */
const landed = new Map<string, number>();

/** As caixas que se puseram por cima durante um arrasto, para voltarem ao que eram. */
let lifted: HTMLElement[] = [];

/**
 * Enquanto se arrasta, o rato não seleciona texto e mostra que leva alguma
 * coisa. E a linha vai por cima de tudo: na web cada View faz a sua camada
 * (z-index 0), por isso o z-index da linha não chega às outras secções — sobem
 * também as caixas onde ela está.
 */
function dragCursor(on: boolean, id?: string) {
  if (Platform.OS !== 'web') return;
  document.body.style.userSelect = on ? 'none' : '';
  document.body.style.cursor = on ? 'grabbing' : '';
  for (const el of lifted) el.style.zIndex = '';
  lifted = [];
  if (!on) return;
  window.getSelection()?.removeAllRanges();
  let el = document.querySelector<HTMLElement>(`[data-task-id="${id}"]`)?.parentElement ?? null;
  while (el && el !== document.body) {
    el.style.zIndex = '10';
    lifted.push(el);
    el = el.parentElement;
  }
}

type Drag = { id: string; from: number; target: number; h: number };

/**
 * Um bloco de tarefas com cabeçalho opcional — a peça de que as listas são
 * feitas. Também é onde se arrasta para reordenar: a linha agarrada segue o
 * rato e as outras afastam-se para lhe dar lugar.
 *
 * Com `zone`, a secção também recebe tarefas arrastadas de outra secção da
 * página: largada lá, a tarefa ganha o `patch` (a secção do projeto, hoje ou
 * esta noite) e fica no sítio onde se largou. `empty` é o que se lê numa
 * secção vazia, para haver onde largar.
 */
export function TaskSection({
  title,
  tasks,
  context,
  trailing,
  first,
  zone,
  head,
  add,
  children,
}: {
  title?: string;
  tasks: Task[];
  context: RowContext;
  trailing?: ReactNode;
  first?: boolean;
  zone?: { id: string; patch: Partial<Task>; empty?: string };
  /** Um cabeçalho próprio (o título editável de uma secção do projeto); também conta para largar. */
  head?: ReactNode;
  /** No telemóvel, uma linha "Adicionar tarefa" no fim, que cria a tarefa aqui com isto. */
  add?: Partial<Task>;
  children?: ReactNode;
}) {
  const frame = useFrame();
  const wide = useIsWide();
  const store = useStore();
  const actions = useTaskActions();
  const section = useId();
  const [drag, setDrag] = useState<Drag | null>(null);
  const layouts = useRef(new Map<string, { y: number; h: number }>());
  // Largar um arrasto ou acabar um toque longo também larga um clique; esse não abre nada.
  const swallowPress = useRef(false);
  const ids = tasks.map((t) => t.id);
  const canReorder = wide && context !== 'logbook' && context !== 'upcoming';
  const zoneKey: DropTarget | null = zone ? `zone:${zone.id}` : null;
  const zonePatch = zone ? JSON.stringify(zone.patch) : null;
  useEffect(() => {
    if (!zone || !zonePatch) return;
    zones.set(zone.id, JSON.parse(zonePatch));
    return () => {
      zones.delete(zone.id);
    };
  }, [zone?.id, zonePatch]); // eslint-disable-line react-hooks/exhaustive-deps

  // Comparar com o que se mostrou da última vez: o que saiu fica a fechar-se no
  // sítio onde estava, o que entrou abre-se.
  const sig = tasks.map((t) => t.id + t.updated_at).join('|');
  const [shown, setShown] = useState<Shown>(() => ({ sig, order: ids, byId: new Map(tasks.map((t) => [t.id, t])), gone: new Map(), fresh: new Set() }));
  if (shown.sig !== sig) {
    const incoming = new Set(ids);
    const before = new Set(shown.order);
    const left = shown.order.filter((id) => !incoming.has(id) && !shown.gone.has(id));
    const arrived = ids.filter((id) => !before.has(id) && !landed.has(id));
    const bulk = left.length > BULK || arrived.length > BULK || (left.length > 0 && left.length === before.size);
    const gone = new Map(bulk ? [] : [...shown.gone].filter(([id]) => !incoming.has(id)));
    if (!bulk) {
      shown.order.forEach((id, at) => {
        const task = shown.byId.get(id);
        if (!incoming.has(id) && !gone.has(id) && !landed.has(id) && task) gone.set(id, { task, at });
      });
    }
    setShown({ sig, order: withGone(tasks, gone).map((t) => t.id), byId: new Map(tasks.map((t) => [t.id, t])), gone, fresh: new Set(bulk ? [] : arrived) });
  }
  useEffect(() => {
    if (!shown.gone.size) return;
    const timer = setTimeout(() => setShown((s) => ({ ...s, gone: new Map(), order: s.order.filter((id) => !s.gone.has(id)) })), COLLAPSE_MS + 60);
    return () => clearTimeout(timer);
  }, [shown.gone]);
  const display = withGone(tasks, shown.gone);

  const press = (task: Task, e: GestureResponderEvent) => {
    if (swallowPress.current) {
      swallowPress.current = false;
      return;
    }
    const mouse = e.nativeEvent as unknown as { metaKey?: boolean; ctrlKey?: boolean; shiftKey?: boolean };
    const sel = frame.selection;
    if (mouse.metaKey || mouse.ctrlKey) {
      frame.select(sel.includes(task.id) ? sel.filter((x) => x !== task.id) : [...sel, task.id]);
      return;
    }
    if (mouse.shiftKey && sel.length && Platform.OS === 'web') {
      // Do último selecionado até este, pela ordem em que aparecem no ecrã.
      const order = [...document.querySelectorAll('[data-task-id]')].map((el) => el.getAttribute('data-task-id')!);
      const a = order.indexOf(sel[sel.length - 1]);
      const b = order.indexOf(task.id);
      if (a >= 0 && b >= 0) {
        const range = order.slice(Math.min(a, b), Math.max(a, b) + 1);
        frame.select([...new Set([...sel, ...range])]);
        return;
      }
    }
    if (frame.selecting) {
      const next = sel.includes(task.id) ? sel.filter((x) => x !== task.id) : [...sel, task.id];
      frame.select(next, { selecting: next.length > 0 });
      return;
    }
    frame.select([task.id]);
    // No telemóvel também abre no sítio, dentro da lista: nada de folha a subir.
    frame.open(task.id, { inline: true });
  };

  // Na web, as linhas medem-se de novo quando o arrasto começa: o onLayout só
  // avisa quando o tamanho muda, e depois de uma reordenação as posições
  // guardadas já eram as de antes.
  // Ficam à parte das do onLayout: durante o arrasto o lugar da linha fecha-se
  // (altura 0) e o onLayout escrevia por cima as medidas do início.
  const dragRects = useRef(new Map<string, { y: number; h: number }>());
  const measuredFor = useRef<string | null>(null);
  // O último alvo visto, já, sem esperar pelo React: um arrasto rápido larga
  // antes de o estado chegar, e a tarefa caía no lugar do movimento anterior.
  const live = useRef<{ hover: DropTarget | null; slot: DropSlot | null; target: number } | null>(null);
  const measureRows = () => {
    dragRects.current = new Map(layouts.current);
    if (Platform.OS !== 'web') return;
    for (const el of document.querySelectorAll(`[data-section="${section}"]`)) {
      const r = el.getBoundingClientRect();
      dragRects.current.set(el.getAttribute('data-task-id')!, { y: r.top, h: r.height });
    }
  };

  const targetFor = (id: string, dy: number) => {
    const rects = dragRects.current;
    const me = rects.get(id);
    if (!me) return ids.indexOf(id);
    const center = me.y + me.h / 2 + dy;
    return ids.filter((x) => x !== id && (rects.get(x)?.y ?? 0) + (rects.get(x)?.h ?? 0) / 2 < center).length;
  };

  const drop = (id: string) => {
    measuredFor.current = null;
    swallowPress.current = true;
    setTimeout(() => (swallowPress.current = false), 80);
    const seen = live.current;
    live.current = null;
    const target = seen ? seen.hover : frame.dropHover;
    const moving = frame.selection.includes(id) && frame.selection.length > 1 ? frame.selection : [id];
    const slot = seen ? seen.slot : frame.dropSlot;
    const from = ids.indexOf(id);
    const to = seen ? seen.target : (drag?.target ?? from);
    dragCursor(false);
    if (target?.startsWith('zone:')) {
      const patch = zones.get(target.slice('zone:'.length));
      if (patch && slot?.zone === target && zoneRows?.zone === target) {
        // Tudo no mesmo instante: a tarefa entra no lugar aberto, o lugar fecha-se.
        const order = zoneRows.rows.map((r) => r.id).filter((x) => !moving.includes(x));
        order.splice(slot.index, 0, ...moving);
        // Guarda-se onde a arrastada estava no ecrã: na secção nova parte
        // dali para o lugar, em vez de aparecer lá de repente.
        const at = Platform.OS === 'web' ? document.querySelector(`[data-task-id="${id}"]`)?.getBoundingClientRect().top : undefined;
        for (const m of moving) landed.set(m, m === id && at !== undefined ? at : NaN);
        setTimeout(() => moving.forEach((m) => landed.delete(m)), 600);
        for (const m of moving) store.updateTask(m, patch);
        store.reorderTasks(order);
      }
      frame.setDropHover(null);
    } else if (target) {
      if (target === 'inbox') {
        actions.setWhen(moving, 'clear');
        actions.move(moving, null);
      } else if (target === 'today') actions.setWhen(moving, 'today');
      else actions.move(moving, target.slice('folder:'.length));
      frame.setDropHover(null);
    } else if (from >= 0 && to !== from) {
      const next = ids.filter((x) => x !== id);
      next.splice(to, 0, id);
      store.reorderTasks(next);
    }
    zoneRows = null;
    frame.setDropSlot(null);
    haptic('drop');
    setDrag(null);
  };

  // Uma tarefa de outra secção por cima desta: as linhas a partir do lugar descem.
  const incomingSlot: DropSlot | null = zoneKey && frame.dropSlot?.zone === zoneKey ? frame.dropSlot : null;
  const shift = (i: number, h: number, id: string) => {
    if (incomingSlot && !drag) return i >= incomingSlot.index ? incomingSlot.h : 0;
    if (!drag) return 0;
    // A agarrada também sabe quanto se deslocou o seu lugar: é daí que assenta ao largar.
    if (id === drag.id) return (drag.target - drag.from) * h;
    if (drag.from < drag.target && i > drag.from && i <= drag.target) return -h;
    if (drag.target < drag.from && i >= drag.target && i < drag.from) return h;
    return 0;
  };

  // As linhas recebem um só objeto de ações, que nunca muda; por baixo chama
  // sempre a versão mais recente das funções desta secção. Assim uma linha só
  // se redesenha quando muda o que ela mostra.
  const current: SectionHandlers = {
    press,
    toggle: (task) => {
      if (!task.is_completed) frame.linger(task.id);
      store.toggleTask(task);
    },
    action: (task, name) => {
      if (name === 'complete') current.toggle(task);
      else if (name === 'when' || name === 'move') frame.openMenu({ ids: [task.id], at: null, mode: name });
      else if (name === 'trash') actions.trash([task.id]);
    },
    layout: (id, e) => layouts.current.set(id, { y: e.nativeEvent.layout.y, h: e.nativeEvent.layout.height }),
    dragStart: (id) => {
      measureRows();
      measuredFor.current = id;
      live.current = null;
      dragCursor(true, id);
      const from = ids.indexOf(id);
      setDrag({ id, from, target: from, h: dragRects.current.get(id)?.h ?? 40 });
    },
    dragMove: (id, dy, x, y) => {
      // Por cima da própria secção é reordenar; por cima de outra, esta fecha o
      // lugar da tarefa e a outra abre-lhe um.
      // Nos espaços entre secções (onde não há alvo nenhum) o lugar aberto fica
      // onde estava, para não fechar e abrir a piscar ao passar de uma para outra.
      const raw = dropTargetAt(x, y, id);
      let hover: DropTarget | null = raw === zoneKey ? null : (raw ?? live.current?.slot?.zone ?? null);
      // O lugar conta-se pelo meio da linha arrastada, que vai onde se agarrou, não pelo ponteiro.
      const me = dragRects.current.get(id);
      const slot = hover?.startsWith('zone:') ? slotIn(hover, id, me ? me.y + me.h / 2 + dy : y) : null;
      const open: DropSlot | null = hover && slot !== null ? { zone: hover, index: slot, h: me?.h ?? 40 } : null;
      frame.setDropSlot(open);
      if (!open) {
        zoneRows = null;
        if (hover?.startsWith('zone:')) hover = null;
      }
      const from = ids.indexOf(id);
      const target = hover ? from : targetFor(id, dy);
      live.current = { hover, slot: open, target };
      if (drag && target !== drag.target) setDrag({ ...drag, target });
      else if (!drag) {
        // Mede-se uma vez por arrasto: medida a meio, a linha já ia deslocada.
        if (measuredFor.current !== id) measureRows();
        setDrag({ id, from, target, h: dragRects.current.get(id)?.h ?? 40 });
      }
      frame.setDropHover(hover);
    },
    dragEnd: (id) => drop(id),
    longPress: (id) => {
      swallowPress.current = true;
      haptic('select');
      frame.select([...new Set([...frame.selection, id])], { selecting: true });
    },
    swipe: (id, dir) => {
      if (dir === 'left') actions.trash([id]);
      else {
        frame.select([id]);
        frame.openMenu({ ids: [id], at: null, mode: 'when' });
      }
    },
  };
  const latest = useRef(current);
  useLayoutEffect(() => {
    latest.current = current;
  });
  const [handlers] = useState<SectionHandlers>(() => ({
    press: (t, e) => latest.current.press(t, e),
    toggle: (t) => latest.current.toggle(t),
    action: (t, n) => latest.current.action(t, n),
    layout: (id, e) => latest.current.layout(id, e),
    dragStart: (id) => latest.current.dragStart(id),
    dragMove: (id, dy, x, y) => latest.current.dragMove(id, dy, x, y),
    dragEnd: (id) => latest.current.dragEnd(id),
    longPress: (id) => latest.current.longPress(id),
    swipe: (id, dir) => latest.current.swipe(id, dir),
  }));

  // O que cada linha mostra e não está na tarefa: o nome da pasta e os passos.
  const folderNames = new Map(store.folders.map((f) => [f.id, f.name]));
  // Em "Em breve", a cor da área de cada tarefa, como no calendário.
  const areaColors = new Map<string, string | undefined>();
  const areaColor = (folderId: string | null) => {
    if (context !== 'upcoming' || !folderId) return undefined;
    if (!areaColors.has(folderId)) areaColors.set(folderId, areaOf(folderId, store.folders)?.color_hex || undefined);
    return areaColors.get(folderId);
  };
  const noteOf = useTaskNotes();
  const c = useColors();
  const inCard = !wide && Platform.OS === 'web' && (display.length > 0 || !!add);
  const steps = new Map<string, { done: number; total: number }>();
  for (const item of store.checklist_items) {
    const n = steps.get(item.task_id) ?? { done: 0, total: 0 };
    n.total += 1;
    if (item.is_done) n.done += 1;
    steps.set(item.task_id, n);
  }

  return (
    <View {...(zoneKey ? webData({ drop: zoneKey }) : {})}>
      {title ? <SectionHeader title={title} trailing={trailing} style={first ? { marginTop: 0 } : undefined} /> : null}
      {head}
      {zone?.empty && display.length === 0 && !incomingSlot ? (
        <Text variant="meta" color="textQuaternary" style={styles.zoneEmpty}>{zone.empty}</Text>
      ) : null}
      {/* No telemóvel, as linhas vivem num cartão de cantos redondos (o fio da última fica cortado). */}
      <View style={inCard ? [styles.card, { backgroundColor: c.card }] : undefined}>
      <View style={inCard ? styles.cardInner : undefined}>
      {display.map((t, i) => (
        <TaskItem
          key={t.id}
          task={t}
          context={context}
          section={section}
          wide={wide}
          canDrag={canReorder}
          selected={frame.selection.includes(t.id)}
          editing={frame.editing?.id === t.id && (wide || !!frame.editing.inline)}
          active={drag?.id === t.id}
          away={drag?.id === t.id && !!frame.dropSlot}
          offset={shift(i, drag?.h ?? 0, t.id)}
          animate={!!drag || !!incomingSlot}
          appear={shown.fresh.has(t.id)}
          collapse={shown.gone.has(t.id)}
          folderName={context !== 'folder' && t.folder_id ? folderNames.get(t.folder_id) : undefined}
          areaColor={areaColor(t.folder_id)}
          stepsDone={steps.get(t.id)?.done ?? 0}
          stepsTotal={steps.get(t.id)?.total ?? 0}
          note={noteOf(t)}
          handlers={handlers}
        />
      ))}
      <Gap h={incomingSlot?.h ?? 0} />
      {add && !wide && Platform.OS === 'web' && <AddRow fields={add} />}
      </View>
      </View>
      <View>{children}</View>
    </View>
  );
}

/**
 * No telemóvel, adicionar acontece na própria lista: a linha cria a tarefa no
 * fim, já aberta no sítio e a escrever; se ficar sem título, desaparece.
 */
function AddRow({ fields }: { fields: Partial<Task> }) {
  const { addTask } = useStore();
  const frame = useFrame();
  const c = useColors();
  return (
    <Pressable
      onPress={() => frame.open(addTask({ ...frame.defaults, ...fields }).id, { discardIfEmpty: true, inline: true })}
      accessibilityRole="button"
      accessibilityLabel="Adicionar tarefa"
      style={({ pressed }) => [styles.addRow, { borderBottomColor: c.rowLine, opacity: pressed ? 0.5 : 1 }]}>
      <View style={styles.addIcon}>
        <Icon name="add" size={18} color="textTertiary" />
      </View>
      <Text variant="row" color="textTertiary">Adicionar tarefa</Text>
    </Pressable>
  );
}

/**
 * O fundo de uma secção cresce o lugar que abre a uma tarefa vinda de outra,
 * para as linhas que descem não taparem o que vem a seguir. Ao largar, a
 * tarefa ocupa o lugar e isto volta a zero no mesmo instante.
 */
function Gap({ h }: { h: number }) {
  const height = useSharedValue(0);
  useLayoutEffect(() => {
    height.set(h ? withTiming(h, timing.standard) : 0);
  }, [h, height]);
  const style = useAnimatedStyle(() => ({ height: height.get() }));
  return <Animated.View style={style} />;
}

/** A lista com as linhas que estão a sair de volta ao sítio onde estavam. */
function withGone(tasks: Task[], gone: Map<string, { task: Task; at: number }>): Task[] {
  if (!gone.size) return tasks;
  const out = [...tasks];
  for (const { task, at } of [...gone.values()].sort((a, b) => a.at - b.at)) out.splice(Math.min(at, out.length), 0, task);
  return out;
}

const SWIPE = 72;

type SectionHandlers = RowHandlers & {
  layout: (id: string, e: LayoutChangeEvent) => void;
  dragStart: (id: string) => void;
  dragMove: (id: string, dy: number, x: number, y: number) => void;
  dragEnd: (id: string) => void;
  longPress: (id: string) => void;
  swipe: (id: string, dir: 'left' | 'right') => void;
};

type ItemProps = {
  task: Task;
  context: RowContext;
  section: string;
  wide: boolean;
  canDrag: boolean;
  selected: boolean;
  editing: boolean;
  active: boolean;
  /** A tarefa arrastada está por cima de outra secção: o lugar dela aqui fecha-se. */
  away?: boolean;
  offset: number;
  animate: boolean;
  /** Chegou agora à lista: abre-se a partir de zero. */
  appear: boolean;
  /** Já saiu da lista: fecha-se até zero e depois desaparece. */
  collapse: boolean;
  folderName?: string;
  areaColor?: string;
  stepsDone: number;
  stepsTotal: number;
  note?: Note;
  handlers: SectionHandlers;
};

/** Uma linha da lista com os seus gestos. Só se redesenha quando muda alguma destas props. */
const TaskItem = memo(function TaskItem(props: ItemProps) {
  const { task, context, wide, selected, editing, folderName, areaColor, stepsDone, stepsTotal, note, handlers } = props;
  return (
    <GestureRow {...props}>
      <TaskRow task={task} context={context} wide={wide} selected={selected} editing={editing} folderName={folderName} areaColor={areaColor} stepsDone={stepsDone} stepsTotal={stepsTotal} note={note} handlers={handlers} />
    </GestureRow>
  );
});

// Na web, as linhas fora do ecrã não se desenham até lá chegarem.
const offscreen = (Platform.OS === 'web' ? { contentVisibility: 'auto', containIntrinsicSize: 'auto 44px' } : {}) as object;

/**
 * Os gestos de uma linha. No computador, arrastar com o rato reordena (e pode
 * largar-se na sidebar). No telemóvel, deslizar para a direita escolhe
 * "Quando", para a esquerda apaga, e um toque longo começa uma seleção.
 */
function GestureRow({ task, section, wide, canDrag, editing, active, away, offset, animate, appear, collapse, handlers, children }: ItemProps & { children: ReactNode }) {
  const id = task.id;
  const c = useColors();
  const ty = useSharedValue(0);
  const tx = useSharedValue(0);
  const [swipeDir, setSwipeDir] = useState<'left' | 'right' | null>(null);
  // A altura da linha fica presa à última medida: quando o conteúdo muda
  // (abrir a tarefa no sítio, fechá-la), a caixa não salta — anima até à
  // altura nova. -1 é "ainda não medida", e aí manda o conteúdo.
  const height = useSharedValue(appear ? 0 : -1);
  const fade = useSharedValue(appear ? 0 : 1);
  // Enquanto anima, o que passa da caixa fica escondido; parada, a tarefa
  // aberta (ou arrastada) mostra a sombra inteira.
  const moving = useSharedValue(appear);
  const measured = useRef(-1);

  const resize = (next: number) => {
    if (collapse) return;
    const before = measured.current;
    measured.current = next;
    if (before < 0 && !appear) {
      height.set(next);
      return;
    }
    if (before === next) return;
    // A tarefa aberta no sítio toma logo a altura nova, sem cortar nada: o
    // cartão é mais largo do que a linha e tem sombra, e uma caixa a crescer
    // com o resto escondido cortava-lhe as pontas. Quem anima é o cartão.
    if (editing) {
      moving.set(false);
      height.set(next);
      fade.set(withTiming(1, timing.fast));
      return;
    }
    moving.set(true);
    height.set(withTiming(next, timing.standard, (done) => done && moving.set(false)));
    if (before < 0) fade.set(withTiming(1, timing.standard));
  };

  useEffect(() => {
    if (!collapse) return;
    moving.set(true);
    if (height.get() < 0) height.set(measured.current > 0 ? measured.current : 40);
    height.set(withTiming(0, { ...timing.standard, duration: COLLAPSE_MS }));
    fade.set(withTiming(0, { ...timing.fast, duration: COLLAPSE_MS * 0.7 }));
  }, [collapse, height, fade, moving]);

  const box = useAnimatedStyle(() => {
    const h = height.get();
    if (h < 0) return { opacity: fade.get() };
    // A arrastada nunca se corta: é ela que vai debaixo do rato.
    return { height: h, opacity: fade.get(), overflow: active || (editing && !moving.get()) ? 'visible' : 'hidden' };
  }, [editing, active]);

  // Por cima de outra secção, o lugar da arrastada fecha-se aqui; de volta, reabre.
  const wasAway = useRef(false);
  useEffect(() => {
    if (!!away === wasAway.current) return;
    wasAway.current = !!away;
    if (measured.current < 0) return;
    height.set(withTiming(away ? 0 : measured.current, timing.standard));
  }, [away, height]);

  // Onde se carregou: na web o gesto pode arrancar já longe, com o
  // deslocamento a zero, e a linha ficava atrás do rato.
  const startY = useRef(0);
  // A linha arrastada segue o rato mesmo quando a página se mexe por baixo
  // dele (uma secção fecha o lugar dela, outra abre um): a cada frame vê-se
  // onde está o lugar dela agora e desconta-se o que andou.
  // Também a cada frame se volta a ver onde a linha cairia: as secções mexem-se
  // a animar debaixo do rato parado, e o lugar aberto tem de as acompanhar.
  const follow = useRef({ el: null as HTMLElement | null, top: 0, dy: 0, x: 0, y: 0, moved: false, raf: 0 });
  const track = () => {
    const f = follow.current;
    if (!f.el) return ty.set(f.dy);
    const placed = f.el.getBoundingClientRect().top - new DOMMatrixReadOnly(getComputedStyle(f.el).transform).m42;
    ty.set(f.dy - (placed - f.top));
  };
  const dragPan = usePanGesture({
    enabled: wide && canDrag,
    minDistance: 6,
    runOnJS: true,
    onBegin: (e) => {
      startY.current = e.absoluteY;
    },
    onActivate: () => {
      const f = follow.current;
      f.dy = 0;
      f.moved = false;
      f.el = Platform.OS === 'web' ? document.querySelector<HTMLElement>(`[data-task-id="${id}"]`) : null;
      if (f.el) {
        f.top = f.el.getBoundingClientRect().top - new DOMMatrixReadOnly(getComputedStyle(f.el).transform).m42;
        const loop = () => {
          track();
          if (f.moved) handlers.dragMove(id, f.dy, f.x, f.y);
          f.raf = requestAnimationFrame(loop);
        };
        f.raf = requestAnimationFrame(loop);
      }
      handlers.dragStart(id);
    },
    onUpdate: (e) => {
      const dy = e.absoluteY - startY.current;
      Object.assign(follow.current, { dy, x: e.absoluteX, y: e.absoluteY, moved: true });
      track();
      handlers.dragMove(id, dy, e.absoluteX, e.absoluteY);
    },
    onDeactivate: () => {
      cancelAnimationFrame(follow.current.raf);
      follow.current.el = null;
      handlers.dragEnd(id);
    },
  });

  const swipePan = usePanGesture({
    enabled: !wide,
    activeOffsetX: [-14, 14],
    failOffsetY: [-10, 10],
    runOnJS: true,
    onUpdate: (e) => {
      tx.set(e.translationX);
      const dir = e.translationX > 0 ? 'right' : 'left';
      if (dir !== swipeDir) setSwipeDir(dir);
    },
    onDeactivate: (e) => {
      const fired = Math.abs(e.translationX) > SWIPE;
      tx.set(withSpring(0, spring.snappy));
      setTimeout(() => setSwipeDir(null), 250);
      if (fired) {
        haptic(e.translationX < 0 ? 'destructive' : 'tap');
        handlers.swipe(id, e.translationX < 0 ? 'left' : 'right');
      }
    },
  });

  const longPress = useLongPressGesture({ enabled: !wide, minDuration: 450, runOnJS: true, onActivate: () => handlers.longPress(id) });
  const gesture = useCompetingGestures(wide ? dragPan : swipePan, longPress);

  // O deslocamento das outras linhas durante um arrasto. Muda no mesmo commit
  // em que a ordem nova chega ao ecrã (useLayoutEffect, antes de pintar): se
  // fosse um frame depois, as linhas saltavam o dobro e voltavam.
  // A que acabou de mudar de secção nasce aqui, mas parte de onde o rato a largou.
  useLayoutEffect(() => {
    const from = landed.get(id);
    if (from === undefined || Number.isNaN(from) || Platform.OS !== 'web') return;
    landed.set(id, NaN);
    const top = document.querySelector(`[data-task-id="${id}"]`)?.getBoundingClientRect().top;
    if (top === undefined) return;
    ty.set(from - top);
    ty.set(withSpring(0, spring.snappy));
  }, [id, ty]);

  const shiftY = useSharedValue(0);
  const slot = useRef(0);
  const wasActive = useRef(false);
  useLayoutEffect(() => {
    if (active) {
      slot.current = offset;
      wasActive.current = true;
      return;
    }
    if (wasActive.current) {
      // Largada: a linha já está no lugar novo; parte de onde o rato a deixou.
      wasActive.current = false;
      ty.set(ty.get() - slot.current);
      ty.set(withSpring(0, spring.snappy));
    }
    shiftY.set(animate ? withSpring(offset, spring.standard) : offset);
  }, [active, offset, animate, ty, shiftY]);

  const style = useAnimatedStyle(() => ({
    transform: [{ translateY: active ? ty.get() : shiftY.get() + ty.get() }],
    zIndex: active || ty.get() !== 0 ? 10 : 0,
  }), [active]);
  const slide = useAnimatedStyle(() => ({ transform: [{ translateX: tx.get() }] }));

  return (
    <Animated.View
      onLayout={(e) => handlers.layout(id, e)}
      style={[style, box, !editing && !active && offscreen]}
      pointerEvents={collapse ? 'none' : 'auto'}
      {...webData(collapse ? { leaving: id } : { taskId: id, section })}>
      {!wide && swipeDir && (
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[StyleSheet.absoluteFill, styles.swipeBack, { backgroundColor: swipeDir === 'left' ? c.dangerSoft : c.accentSoft, justifyContent: swipeDir === 'left' ? 'flex-end' : 'flex-start' }]}>
          <Icon name={swipeDir === 'left' ? 'trash-outline' : 'calendar-outline'} size={18} color={swipeDir === 'left' ? 'danger' : 'accentText'} />
          <Text variant="meta" color={swipeDir === 'left' ? 'danger' : 'accentText'}>{swipeDir === 'left' ? 'Apagar' : 'Quando'}</Text>
        </View>
      )}
      <GestureDetector gesture={gesture}>
        <Animated.View
          onLayout={(e) => resize(Math.round(e.nativeEvent.layout.height))}
          // No telemóvel a linha vive num cartão: o fundo é o dele, sem cantos próprios.
          style={[slide, !wide && Platform.OS === 'web' ? { backgroundColor: c.card } : { backgroundColor: c.bg, borderRadius: radius.md }, active && { ...elevation(2, c), backgroundColor: c.raised }]}>
          {children}
        </Animated.View>
      </GestureDetector>
    </Animated.View>
  );
}

/**
 * Uma tarefa não desaparece debaixo do dedo. A que acabou de ser concluída
 * fica um segundo riscada; a que está aberta fica até se fechar, mesmo que
 * já não pertença à lista (passou para amanhã, mudou de projeto). Chamar com
 * a lista filtrada, antes de ordenar e agrupar.
 */
export function useSticky(tasks: Task[]): Task[] {
  const { kept } = useFrame();
  const store = useStore();
  const [seen, setSeen] = useState<string[]>([]);
  const ids = new Set(tasks.map((t) => t.id));
  const extra = seen
    .filter((id) => !ids.has(id) && kept.has(id))
    .map((id) => store.tasks.find((t) => t.id === id))
    .filter((t): t is Task => !!t && !t.deleted_at);
  // Cada uma volta ao sítio onde estava, não para o fim da lista.
  const result = [...tasks];
  for (const t of extra) result.splice(Math.min(seen.indexOf(t.id), result.length), 0, t);
  const key = result.map((t) => t.id).join(',');
  if (key !== seen.join(',')) setSeen(result.map((t) => t.id));
  return result;
}

/** Agrupa mantendo a ordem em que cada grupo aparece pela primeira vez. */
export function groupBy<T>(items: T[], key: (item: T) => string): [string, T[]][] {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const k = key(item);
    const list = groups.get(k);
    if (list) list.push(item);
    else groups.set(k, [item]);
  }
  return [...groups.entries()];
}

const styles = StyleSheet.create({
  zoneEmpty: { paddingVertical: 9, paddingHorizontal: 4 },
  card: { borderRadius: radius.lg, overflow: 'hidden', paddingHorizontal: 8 },
  cardInner: { marginBottom: -1 },
  addRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48, paddingHorizontal: 4, borderBottomWidth: StyleSheet.hairlineWidth },
  addIcon: { width: 20, alignItems: 'center' },
  swipeBack: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, borderRadius: radius.md },
});
