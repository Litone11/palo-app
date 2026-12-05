import { memo, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Platform, StyleSheet, View, type GestureResponderEvent, type LayoutChangeEvent } from 'react-native';
import { GestureDetector, useCompetingGestures, useLongPressGesture, usePanGesture } from 'react-native-gesture-handler';
import Animated, { FadeOut, LinearTransition, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';

import { haptic } from '@/lib/haptics';
import { useStore } from '@/lib/store';
import { useTaskActions } from '@/lib/taskActions';
import { webData } from '@/lib/web';
import type { Task } from '@/lib/types';
import { spring } from '@/theme/motion';
import { elevation, radius } from '@/theme/tokens';
import { useColors } from '@/theme/theme';
import { Icon, SectionHeader, Text, useIsWide } from '@/ui';

import { useFrame, type DropTarget } from './editing';
import { TaskRow, type RowContext, type RowHandlers } from './tasks';

// As linhas que mudam de sítio deslizam; as que saem desvanecem-se.
const move = LinearTransition.springify().damping(spring.standard.damping).stiffness(spring.standard.stiffness).mass(spring.standard.mass);
const leave = FadeOut.duration(200);

/**
 * Acima disto as linhas deixam de deslizar quando outra sai: animar a posição
 * de centenas de linhas custa mais do que o que se ganha em vê-las mexer.
 */
const ANIMATE_LIMIT = 60;


/** O alvo da sidebar por baixo do ponteiro, durante um arrasto (só na web). */
function dropTargetAt(x: number, y: number): DropTarget | null {
  if (Platform.OS !== 'web') return null;
  for (const el of document.elementsFromPoint(x, y)) {
    const target = (el as HTMLElement).closest?.('[data-drop]')?.getAttribute('data-drop');
    if (target) return target as DropTarget;
  }
  return null;
}

type Drag = { id: string; from: number; target: number; h: number };

/**
 * Um bloco de tarefas com cabeçalho opcional — a peça de que as listas são
 * feitas. Também é onde se arrasta para reordenar: a linha agarrada segue o
 * rato e as outras afastam-se para lhe dar lugar.
 */
export function TaskSection({
  title,
  tasks,
  context,
  trailing,
  first,
  children,
}: {
  title?: string;
  tasks: Task[];
  context: RowContext;
  trailing?: ReactNode;
  first?: boolean;
  children?: ReactNode;
}) {
  const frame = useFrame();
  const wide = useIsWide();
  const store = useStore();
  const actions = useTaskActions();
  const section = useId();
  const [drag, setDrag] = useState<Drag | null>(null);
  const [settling, setSettling] = useState(false);
  const layouts = useRef(new Map<string, { y: number; h: number }>());
  // Largar um arrasto ou acabar um toque longo também larga um clique; esse não abre nada.
  const swallowPress = useRef(false);
  const ids = tasks.map((t) => t.id);
  const canReorder = wide && context !== 'logbook' && context !== 'upcoming';
  const small = tasks.length <= ANIMATE_LIMIT;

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
    frame.open(task.id);
  };

  const targetFor = (id: string, dy: number) => {
    const me = layouts.current.get(id);
    if (!me) return ids.indexOf(id);
    const center = me.y + me.h / 2 + dy;
    return ids.filter((x) => x !== id && (layouts.current.get(x)?.y ?? 0) + (layouts.current.get(x)?.h ?? 0) / 2 < center).length;
  };

  const drop = (id: string) => {
    swallowPress.current = true;
    setTimeout(() => (swallowPress.current = false), 80);
    const target = frame.dropHover;
    const moving = frame.selection.includes(id) && frame.selection.length > 1 ? frame.selection : [id];
    if (target) {
      if (target === 'inbox') {
        actions.setWhen(moving, 'clear');
        actions.move(moving, null);
      } else if (target === 'today' || target === 'someday') actions.setWhen(moving, target);
      else actions.move(moving, target.slice('folder:'.length));
      frame.setDropHover(null);
    } else if (drag && drag.target !== drag.from) {
      const next = ids.filter((x) => x !== id);
      next.splice(drag.target, 0, id);
      store.reorderTasks(next);
    }
    haptic('drop');
    setDrag(null);
    setSettling(true);
    setTimeout(() => setSettling(false), 80);
  };

  const shift = (i: number, h: number) => {
    if (!drag) return 0;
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
      const from = ids.indexOf(id);
      setDrag({ id, from, target: from, h: layouts.current.get(id)?.h ?? 40 });
    },
    dragMove: (id, dy, x, y) => {
      const target = targetFor(id, dy);
      if (drag && target !== drag.target) setDrag({ ...drag, target });
      else if (!drag) setDrag({ id, from: ids.indexOf(id), target, h: layouts.current.get(id)?.h ?? 40 });
      frame.setDropHover(dropTargetAt(x, y));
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
  const steps = new Map<string, { done: number; total: number }>();
  for (const item of store.checklist_items) {
    const n = steps.get(item.task_id) ?? { done: 0, total: 0 };
    n.total += 1;
    if (item.is_done) n.done += 1;
    steps.set(item.task_id, n);
  }

  return (
    <Animated.View layout={small && !drag && !settling ? move : undefined}>
      {title ? <SectionHeader title={title} trailing={trailing} style={first ? { marginTop: 0 } : undefined} /> : null}
      {tasks.map((t, i) => (
        <TaskItem
          key={t.id}
          task={t}
          context={context}
          section={section}
          wide={wide}
          canDrag={canReorder}
          selected={frame.selection.includes(t.id)}
          editing={frame.editing?.id === t.id}
          active={drag?.id === t.id}
          offset={shift(i, drag?.h ?? 0)}
          animate={!!drag}
          animateLayout={small && !drag && !settling}
          leaving={frame.kept.has(t.id)}
          folderName={context !== 'folder' && t.folder_id ? folderNames.get(t.folder_id) : undefined}
          stepsDone={steps.get(t.id)?.done ?? 0}
          stepsTotal={steps.get(t.id)?.total ?? 0}
          handlers={handlers}
        />
      ))}
      <View>{children}</View>
    </Animated.View>
  );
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
  offset: number;
  animate: boolean;
  animateLayout: boolean;
  /**
   * A linha vai sair (concluída há pouco, ou aberta e já de fora da lista) e
   * desvanece-se quando sair. As outras saem sem animação: sair de um ecrã
   * com 400 linhas a desvanecer cada uma prendia a app dois segundos.
   */
  leaving: boolean;
  folderName?: string;
  stepsDone: number;
  stepsTotal: number;
  handlers: SectionHandlers;
};

/** Uma linha da lista com os seus gestos. Só se redesenha quando muda alguma destas props. */
const TaskItem = memo(function TaskItem(props: ItemProps) {
  const { task, context, wide, selected, editing, folderName, stepsDone, stepsTotal, handlers } = props;
  return (
    <GestureRow {...props}>
      <TaskRow task={task} context={context} wide={wide} selected={selected} editing={editing} folderName={folderName} stepsDone={stepsDone} stepsTotal={stepsTotal} handlers={handlers} />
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
function GestureRow({ task, section, wide, canDrag, editing, active, offset, animate, animateLayout, leaving, handlers, children }: ItemProps & { children: ReactNode }) {
  const id = task.id;
  const c = useColors();
  const ty = useSharedValue(0);
  const tx = useSharedValue(0);
  const [swipeDir, setSwipeDir] = useState<'left' | 'right' | null>(null);

  const dragPan = usePanGesture({
    enabled: wide && canDrag,
    minDistance: 6,
    runOnJS: true,
    onActivate: () => handlers.dragStart(id),
    onUpdate: (e) => {
      ty.set(e.translationY);
      handlers.dragMove(id, e.translationY, e.absoluteX, e.absoluteY);
    },
    onDeactivate: () => {
      ty.set(0);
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

  const style = useAnimatedStyle(
    () => ({
      transform: [{ translateY: active ? ty.get() : animate ? withSpring(offset, spring.standard) : withTiming(offset, { duration: 0 }) }],
      zIndex: active ? 10 : 0,
    }),
    [active, offset, animate],
  );
  const slide = useAnimatedStyle(() => ({ transform: [{ translateX: tx.get() }] }));

  return (
    <Animated.View
      layout={animateLayout ? move : undefined}
      exiting={leaving ? leave : undefined}
      onLayout={(e) => handlers.layout(id, e)}
      style={[style, !editing && !active && offscreen]}
      {...webData({ taskId: id, section })}>
      {!wide && swipeDir && (
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[StyleSheet.absoluteFill, styles.swipeBack, { backgroundColor: swipeDir === 'left' ? c.dangerSoft : c.accentSoft, justifyContent: swipeDir === 'left' ? 'flex-end' : 'flex-start' }]}>
          <Icon name={swipeDir === 'left' ? 'trash-outline' : 'calendar-outline'} size={18} color={swipeDir === 'left' ? 'danger' : 'accentText'} />
          <Text variant="meta" color={swipeDir === 'left' ? 'danger' : 'accentText'}>{swipeDir === 'left' ? 'Apagar' : 'Quando'}</Text>
        </View>
      )}
      <GestureDetector gesture={gesture}>
        <Animated.View style={[slide, { backgroundColor: c.bg, borderRadius: radius.md }, active && { ...elevation(2, c), backgroundColor: c.raised }]}>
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
  const result = extra.length ? [...tasks, ...extra] : tasks;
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
  swipeBack: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, borderRadius: radius.md },
});
