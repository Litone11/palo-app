import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Platform, type StyleProp, type ViewStyle } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { webData } from '@/lib/web';
import { timing } from '@/theme/motion';

type Drag = { id: string; from: number; target: number; size: number };
type Handlers = { start: (id: string) => void; move: (dy: number, x: number, y: number) => void; end: (x: number, y: number) => number | null; commit: () => void; cancel: () => void };

/**
 * Largar fora do grupo: `over` diz, enquanto se arrasta, por cima de quê se
 * está (para o acender); `drop` decide se ficou lá (true) ou se volta ao grupo.
 */
export type DropOut = { over: (id: string, x: number, y: number) => void; drop: (id: string, x: number, y: number) => boolean };

/** O que cada elemento de um grupo arrastável precisa de saber. */
export type ReorderSlot = { id: string; group: string; offset: number; dragging: boolean; moving: boolean; enabled: boolean; handlers: Handlers };

/**
 * Um grupo que se reordena a arrastar, na vertical. A arrastada segue o rato;
 * as outras abrem-lhe lugar, a deslizar; ao largar, `onCommit` recebe a ordem
 * nova. Cada elemento é um `ReorderItem` com o `slot(i)` dele.
 */
export function useReorder(group: string, ids: string[], onCommit: (ids: string[]) => void, enabled = true, out?: DropOut) {
  const [drag, setDrag] = useState<Drag | null>(null);
  const latest = useRef(drag);
  const rects = useRef<{ top: number; h: number }[]>([]);
  const gap = useRef(0);
  const put = (d: Drag | null) => {
    latest.current = d;
    setDrag(d);
  };
  // Um elemento que não está no ecrã (escondido) não ocupa lugar.
  const size = (i: number) => (rects.current[i].h ? rects.current[i].h + gap.current : 0);

  // Troca de lugar assim que a ponta da arrastada passa o meio da vizinha.
  const targetFor = (from: number, dy: number) => {
    const me = rects.current[from];
    let target = from;
    rects.current.forEach((r, i) => {
      if (!r.h) return;
      const mid = r.top + r.h / 2;
      if (i < from && me.top + dy < mid) target = Math.min(target, i);
      if (i > from && me.top + me.h + dy > mid) target = Math.max(target, i);
    });
    return target;
  };

  const handlers: Handlers = {
    start: (id) => {
      rects.current = ids.map((x) => {
        const r = document.querySelector(`[data-reorder="${group}:${x}"]`)?.getBoundingClientRect();
        return { top: r?.top ?? 0, h: r?.height ?? 0 };
      });
      const [a, b] = rects.current.filter((r) => r.h);
      gap.current = a && b ? Math.max(0, b.top - a.top - a.h) : 0;
      const from = ids.indexOf(id);
      put({ id, from, target: from, size: size(from) });
    },
    move: (dy, x, y) => {
      const d = latest.current;
      if (!d) return;
      out?.over(d.id, x, y);
      const target = targetFor(d.from, dy);
      if (target !== d.target) put({ ...d, target });
    },
    // Quanto a arrastada ainda tem de andar até ao lugar onde fica.
    end: (x, y) => {
      const d = latest.current;
      if (!d) return 0;
      // Fora da caixa do grupo, e aceite lá: sai do grupo, não muda de lugar nele.
      const shown = rects.current.filter((r) => r.h);
      const first = shown[0];
      const last = shown[shown.length - 1];
      const outside = y < first.top - 4 || y > last.top + last.h + 4;
      if (out && outside && out.drop(d.id, x, y)) return null;
      out?.over(d.id, -1, -1);
      let to = 0;
      if (d.target > d.from) for (let i = d.from + 1; i <= d.target; i++) to += size(i);
      else for (let i = d.target; i < d.from; i++) to -= size(i);
      return to;
    },
    commit: () => {
      const d = latest.current;
      if (d && d.target !== d.from) {
        const next = [...ids];
        const [moved] = next.splice(d.from, 1);
        next.splice(d.target, 0, moved);
        onCommit(next);
      }
      put(null);
    },
    cancel: () => put(null),
  };

  const shift = (i: number) => {
    if (!drag || i === drag.from) return 0;
    if (drag.from < drag.target && i > drag.from && i <= drag.target) return -drag.size;
    if (drag.target < drag.from && i >= drag.target && i < drag.from) return drag.size;
    return 0;
  };

  return (i: number): ReorderSlot => ({
    id: ids[i],
    group,
    offset: shift(i),
    dragging: drag?.id === ids[i],
    moving: !!drag,
    enabled: enabled && Platform.OS === 'web',
    handlers,
  });
}

// Depois de largar, o clique que vem com o gesto não abre nada.
function swallowNextClick() {
  const eat = (e: MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
  };
  document.addEventListener('click', eat, { capture: true, once: true });
  setTimeout(() => document.removeEventListener('click', eat, { capture: true }), 300);
}

/**
 * Um elemento de um grupo de `useReorder`. `children` recebe `grip`: o que se
 * embrulhar nele é por onde se agarra (a linha toda, ou só uma pega).
 */
export function ReorderItem({
  slot,
  style,
  lifted,
  children,
}: {
  slot: ReorderSlot;
  style?: StyleProp<ViewStyle>;
  lifted?: StyleProp<ViewStyle>;
  children: (grip: (node: ReactNode) => ReactNode) => ReactNode;
}) {
  const { id, offset, dragging, moving, enabled } = slot;
  const ty = useSharedValue(0);
  const latest = useRef(slot.handlers);
  useEffect(() => {
    latest.current = slot.handlers;
  });
  const active = useRef(false);

  // As outras abrem lugar a deslizar; quando a ordem nova assenta, voltam ao sítio sem animar.
  useLayoutEffect(() => {
    if (dragging) return;
    ty.set(moving ? withTiming(offset, timing.standard) : offset);
  }, [offset, moving, dragging, ty]);

  const pan = usePanGesture({
    enabled,
    minDistance: 4,
    runOnJS: true,
    onActivate: () => {
      active.current = true;
      latest.current.start(id);
    },
    onUpdate: (e: { translationY: number; absoluteX: number; absoluteY: number }) => {
      if (!active.current) return;
      ty.set(e.translationY);
      latest.current.move(e.translationY, e.absoluteX, e.absoluteY);
    },
    onFinalize: (e: { absoluteX: number; absoluteY: number }) => {
      if (!active.current) return;
      active.current = false;
      swallowNextClick();
      const to = latest.current.end(e.absoluteX, e.absoluteY);
      if (to === null) {
        ty.set(0);
        latest.current.cancel();
        return;
      }
      ty.set(withTiming(to, timing.fast));
      setTimeout(() => {
        latest.current.commit();
        ty.set(0);
      }, timing.fast.duration);
    },
  });
  const moved = useAnimatedStyle(() => ({ transform: [{ translateY: ty.get() }] }));
  const grip = (node: ReactNode) => (enabled ? <GestureDetector gesture={pan}>{node}</GestureDetector> : node);

  return (
    <Animated.View {...webData({ reorder: `${slot.group}:${id}` })} style={[style, moved, dragging && [{ zIndex: 10 }, lifted]]}>
      {children(grip)}
    </Animated.View>
  );
}
