import { useLayoutEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, type ViewInstance } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';

import { haptic } from '@/lib/haptics';
import { useStore } from '@/lib/store';
import { radius } from '@/theme/tokens';
import { useColors } from '@/theme/theme';
import { Icon, Text } from '@/ui';

import { measure, rectNow, useCalendar, type Rect } from './context';
import { clock, type Entry } from './model';

/** Quantos píxeis do fundo de uma tarefa com hora a esticam em vez de a mover. */
export const RESIZE_EDGE = 7;

/**
 * Tocar abre, arrastar muda de dia (ou de hora). Só as tarefas se arrastam:
 * os prazos de notas e projetos levam à nota ou ao projeto. Com `onResize`,
 * agarrar pelo fundo estica a tarefa: recebe quanto o rato desceu, e `done`
 * ao largar.
 */
export function useEntryGesture(entry: Entry, onResize?: (dy: number, done: boolean) => void) {
  const cal = useCalendar();
  const ref = useRef<ViewInstance>(null);
  const dragged = useRef(false);
  // O gesto lê sempre a versão mais recente: se os callbacks mudassem a meio de
  // um arrasto (o contexto muda a cada dia por onde passa), o gesto perdia-se.
  const latest = useRef({ cal, entry, onResize });
  useLayoutEffect(() => {
    latest.current = { cal, entry, onResize };
  });
  // Onde se carregou: na web o gesto pode arrancar já longe, com o deslocamento a zero.
  const start = useRef({ x: 0, y: 0 });
  const resizing = useRef(false);
  const [handlers] = useState(() => ({
    onBegin: (e: { absoluteX: number; absoluteY: number }) => {
      start.current = { x: e.absoluteX, y: e.absoluteY };
      const r = latest.current.onResize ? rectNow(ref.current) : null;
      resizing.current = !!r && e.absoluteY >= r.y + r.height - RESIZE_EDGE;
    },
    onActivate: (e: { absoluteX: number; absoluteY: number }) => {
      dragged.current = true;
      if (resizing.current) return;
      const { cal: c, entry: en } = latest.current;
      const x = e.absoluteX;
      const y = e.absoluteY;
      // A tarefa conta-se já deslocada do que o rato andou antes de o gesto
      // arrancar, para o ponto agarrado ser onde se carregou.
      const moved = (r: Rect) => ({ ...r, x: r.x + x - start.current.x, y: r.y + y - start.current.y });
      // Na web mede-se já; um arrasto rápido pode largar antes de uma medição assíncrona.
      const now = rectNow(ref.current);
      if (now) c.dragStart(en, x, y, moved(now));
      else measure(ref.current).then((rect) => dragged.current && c.dragStart(en, x, y, moved(rect)));
    },
    onUpdate: (e: { absoluteX: number; absoluteY: number }) => {
      if (resizing.current) latest.current.onResize?.(e.absoluteY - start.current.y, false);
      else latest.current.cal.dragMove(e.absoluteX, e.absoluteY);
    },
    onFinalize: (e: { absoluteY: number }) => {
      if (!dragged.current) return;
      if (resizing.current) latest.current.onResize?.(e.absoluteY - start.current.y, true);
      else latest.current.cal.dragEnd();
      resizing.current = false;
      // O clique que vem com o largar não abre nada.
      setTimeout(() => {
        dragged.current = false;
      }, 0);
    },
  }));
  const pan = usePanGesture({
    enabled: !!entry.task,
    minDistance: 4,
    runOnJS: true,
    onBegin: handlers.onBegin,
    onActivate: handlers.onActivate,
    onUpdate: handlers.onUpdate,
    onFinalize: handlers.onFinalize,
  });
  const press = () => {
    if (dragged.current) return;
    measure(ref.current).then((rect) => cal.openEntry(entry, rect));
  };
  return { ref, pan, press, dragging: cal.drag?.entry.key === entry.key, open: cal.openKey === entry.key };
}

/** O círculo de uma tarefa no calendário: tocar conclui, sem a abrir. */
export function Ring({ entry, light }: { entry: Entry; light?: boolean }) {
  const c = useColors();
  const store = useStore();
  const task = entry.task;
  if (!task) return null;
  const ink = light ? c.onAccent : entry.done ? c.textTertiary : c.control;
  return (
    <Pressable
      hitSlop={6}
      onPress={() => {
        if (!task.is_completed) haptic('tap');
        store.toggleTask(task);
      }}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: entry.done }}
      accessibilityLabel={entry.title || 'Nova tarefa'}
      style={[styles.ring, { borderColor: ink }, entry.done && { backgroundColor: ink }]}>
      {entry.done && <Icon name="checkmark" size={8} color={light ? 'accent' : 'bg'} />}
    </Pressable>
  );
}

/**
 * Uma entrada pequena, numa célula do mês ou na linha "dia todo" da semana.
 * Sem hora tem fundo, como os eventos de dia inteiro; com hora é só texto,
 * com a hora à direita.
 */
export function EventChip({ entry }: { entry: Entry }) {
  const c = useColors();
  const { ref, pan, press, dragging, open } = useEntryGesture(entry);
  const timed = entry.minutes !== undefined;
  const fg = open ? 'onAccent' : entry.overdue ? 'danger' : entry.done ? 'textTertiary' : 'text';
  return (
    <GestureDetector gesture={pan}>
      <Pressable
        ref={ref}
        onPress={press}
        accessibilityRole="button"
        accessibilityLabel={[entry.kind === 'deadline' ? `Prazo: ${entry.title}` : entry.title || 'Nova tarefa', timed ? clock(entry.minutes!) : null, entry.done ? 'feita' : null].filter(Boolean).join(', ')}
        style={(state) => {
          const hovered = (state as { hovered?: boolean }).hovered;
          const bg = open ? c.accent : timed || entry.kind === 'deadline' ? (hovered ? c.hover : 'transparent') : hovered ? c.pressed : c.well;
          return [styles.chip, { backgroundColor: bg, opacity: dragging ? 0.35 : 1 }];
        }}>
        {entry.kind === 'deadline' ? (
          <Icon name="flag-outline" size={11} color={fg} />
        ) : (
          <Ring entry={entry} light={open} />
        )}
        <Text
          variant="meta"
          color={fg}
          numberOfLines={1}
          style={[styles.label, entry.done && styles.done, !entry.title && !open && { color: c.textTertiary }]}>
          {entry.title || 'Nova tarefa'}
        </Text>
        {entry.due && entry.kind === 'task' && <Icon name="flag-outline" size={10} color={entry.overdue && !open ? 'danger' : open ? 'onAccent' : 'textTertiary'} />}
        {timed && <Text variant="meta" color={open ? 'onAccent' : 'textTertiary'} style={[styles.label, styles.time]}>{clock(entry.minutes!)}</Text>}
      </Pressable>
    </GestureDetector>
  );
}

export const CHIP_HEIGHT = 20;

const styles = StyleSheet.create({
  chip: { height: CHIP_HEIGHT, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 5, borderRadius: radius.sm - 1 },
  label: { fontSize: 12, lineHeight: 15, flexShrink: 1 },
  time: { flexShrink: 0, marginLeft: 'auto', fontVariant: ['tabular-nums'] },
  done: { textDecorationLine: 'line-through' },
  ring: { width: 10, height: 10, borderRadius: 5, borderWidth: 1.25, alignItems: 'center', justifyContent: 'center' },
});
