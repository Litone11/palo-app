import { useId, useRef, useState, type ReactNode } from 'react';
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
import { TaskRow, type RowContext } from './tasks';

// As linhas que mudam de sítio deslizam; as que saem desvanecem-se.
const move = LinearTransition.springify().damping(spring.standard.damping).stiffness(spring.standard.stiffness).mass(spring.standard.mass);
const leave = FadeOut.duration(200);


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

  return (
    <Animated.View layout={drag || settling ? undefined : move}>
      {title ? <SectionHeader title={title} trailing={trailing} style={first ? { marginTop: 0 } : undefined} /> : null}
      {tasks.map((t, i) => (
        <GestureRow
          key={t.id}
          task={t}
          data={webData({ taskId: t.id, section })}
          wide={wide}
          canDrag={canReorder}
          active={drag?.id === t.id}
          offset={shift(i, drag?.h ?? 0)}
          animate={!!drag}
          layout={drag || settling ? undefined : move}
          onLayout={(e) => layouts.current.set(t.id, { y: e.nativeEvent.layout.y, h: e.nativeEvent.layout.height })}
          onDragStart={() => {
            const from = ids.indexOf(t.id);
            setDrag({ id: t.id, from, target: from, h: layouts.current.get(t.id)?.h ?? 40 });
          }}
          onDragMove={(dy, x, y) => {
            const target = targetFor(t.id, dy);
            if (drag && target !== drag.target) setDrag({ ...drag, target });
            else if (!drag) setDrag({ id: t.id, from: i, target, h: layouts.current.get(t.id)?.h ?? 40 });
            frame.setDropHover(dropTargetAt(x, y));
          }}
          onDragEnd={() => drop(t.id)}
          onLongPress={() => {
            swallowPress.current = true;
            haptic('select');
            frame.select([...new Set([...frame.selection, t.id])], { selecting: true });
          }}
          onSwipe={(dir) => {
            if (dir === 'left') actions.trash([t.id]);
            else {
              frame.select([t.id]);
              frame.openMenu({ ids: [t.id], at: null, mode: 'when' });
            }
          }}>
          <TaskRow task={t} context={context} selected={frame.selection.includes(t.id)} onPress={(e) => press(t, e)} />
        </GestureRow>
      ))}
      <View>{children}</View>
    </Animated.View>
  );
}

const SWIPE = 72;

/**
 * Os gestos de uma linha. No computador, arrastar com o rato reordena (e pode
 * largar-se na sidebar). No telemóvel, deslizar para a direita escolhe
 * "Quando", para a esquerda apaga, e um toque longo começa uma seleção.
 */
function GestureRow({
  task,
  data,
  wide,
  canDrag,
  active,
  offset,
  animate,
  layout,
  onLayout,
  onDragStart,
  onDragMove,
  onDragEnd,
  onLongPress,
  onSwipe,
  children,
}: {
  task: Task;
  data: object;
  wide: boolean;
  canDrag: boolean;
  active: boolean;
  offset: number;
  animate: boolean;
  layout: typeof move | undefined;
  onLayout: (e: LayoutChangeEvent) => void;
  onDragStart: () => void;
  onDragMove: (dy: number, x: number, y: number) => void;
  onDragEnd: () => void;
  onLongPress: () => void;
  onSwipe: (dir: 'left' | 'right') => void;
  children: ReactNode;
}) {
  const c = useColors();
  const ty = useSharedValue(0);
  const tx = useSharedValue(0);
  const [swipeDir, setSwipeDir] = useState<'left' | 'right' | null>(null);

  const dragPan = usePanGesture({
    enabled: wide && canDrag,
    minDistance: 6,
    runOnJS: true,
    onActivate: () => onDragStart(),
    onUpdate: (e) => {
      ty.set(e.translationY);
      onDragMove(e.translationY, e.absoluteX, e.absoluteY);
    },
    onDeactivate: () => {
      ty.set(0);
      onDragEnd();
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
        onSwipe(e.translationX < 0 ? 'left' : 'right');
      }
    },
  });

  const longPress = useLongPressGesture({ enabled: !wide, minDuration: 450, runOnJS: true, onActivate: () => onLongPress() });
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
    <Animated.View layout={layout} exiting={leave} onLayout={onLayout} style={style} {...data}>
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
