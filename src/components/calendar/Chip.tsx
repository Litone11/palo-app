import { useLayoutEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, View, type ViewInstance } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';

import { haptic } from '@/lib/haptics';
import { useStore } from '@/lib/store';
import { recurrenceName } from '@/lib/types';
import { radius, tabular, withAlpha } from '@/theme/tokens';
import { useColors } from '@/theme/theme';
import { Icon, Text } from '@/ui';

import { measure, rectNow, useCalendar, type Rect } from './context';
import { clock, DEFAULT_SPAN, type Entry } from './model';

const smooth = Platform.OS === 'web' ? ({ transitionProperty: 'background-color, border-color', transitionDuration: '140ms' } as object) : null;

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
  // Por marcar: a cor da área, quando a tarefa tem uma; a prioridade não se
  // sobrepõe a ela. Sem área: o azul da prioridade, ou o contorno cinzento.
  // Feita: o verde.
  const tone = entry.color ?? (task.priority < 4 ? c[(['p1', 'p2', 'p3'] as const)[task.priority - 1]] : c.control);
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
      style={(state) => [
        styles.ring,
        smooth,
        light
          ? { borderColor: c.onAccent, backgroundColor: entry.done ? c.onAccent : 'transparent' }
          : entry.done
            ? { borderColor: c.doneText, backgroundColor: c.doneFill }
            : { borderColor: (state as { hovered?: boolean }).hovered ? c.textSecondary : tone },
      ]}>
      {entry.done && <Icon name="checkmark" size={9} color={light ? 'accent' : 'doneCheck'} />}
    </Pressable>
  );
}

/** A bandeira de um prazo: âmbar enquanto vem aí, vermelha quando passou. */
function Flag({ entry, light }: { entry: Entry; light?: boolean }) {
  return (
    <View style={styles.flag}>
      <Icon name="flag" size={11} color={light ? 'onAccent' : entry.overdue ? 'danger' : 'statusReview'} />
    </View>
  );
}

/**
 * Uma entrada do calendário, na linha "dia todo" da semana ou num dia do mês:
 * uma caixa com o visto (ou a bandeira de um prazo), o nome e, por baixo, o
 * projeto, se repete e quando. Os prazos vão em âmbar e, já passados, a
 * vermelho. `compact` deixa só uma linha, para as células do mês.
 */
export function EventChip({ entry, compact }: { entry: Entry; compact?: boolean }) {
  const c = useColors();
  const { folders } = useStore();
  const { ref, pan, press, dragging, open } = useEntryGesture(entry);
  const timed = entry.minutes !== undefined;
  const deadline = entry.kind === 'deadline';
  const task = entry.task;
  const folder = task?.folder_id ? folders.find((f) => f.id === task.folder_id && !f.deleted_at) : undefined;
  const title = open ? 'onAccent' : entry.overdue ? 'overdueText' : entry.done ? 'doneText' : 'text';
  const soft = open ? 'onAccent' : 'textTertiary';
  const faint = open ? 'onAccent' : 'textQuaternary';
  const span = timed ? `${clock(entry.minutes!)}–${clock(Math.min(24 * 60, entry.minutes! + (entry.span ?? DEFAULT_SPAN)))}` : null;
  // Por baixo do nome, o que ajuda a reconhecer: o prazo passado, o projeto, a repetição.
  const meta = compact
    ? []
    : [
        entry.overdue && (
          <Text key="late" variant="small" color={open ? 'onAccent' : 'danger'} style={[styles.meta, { fontWeight: '500' }]}>Prazo vencido</Text>
        ),
        span && <Text key="time" variant="small" color={soft} style={[styles.meta, tabular]}>{span}</Text>,
        folder && (
          <View key="folder" style={styles.folder}>
            {entry.color && <View style={[styles.dot, { backgroundColor: open ? c.onAccent : entry.color }]} />}
            <Text variant="small" color={soft} numberOfLines={1} style={[styles.meta, { flexShrink: 1 }]}>{folder.name}</Text>
          </View>
        ),
        task?.recurrence ? (
          <View key="repeat" style={styles.folder}>
            <Icon name="repeat" size={10} color={faint} />
            <Text variant="small" color={faint} style={styles.meta}>{recurrenceName(task.recurrence)}</Text>
          </View>
        ) : task?.when_bucket === 'evening' && !deadline ? (
          <Text key="evening" variant="small" color={faint} style={styles.meta}>Esta noite</Text>
        ) : null,
      ].filter(Boolean);
  return (
    <GestureDetector gesture={pan}>
      <Pressable
        ref={ref}
        onPress={press}
        accessibilityRole="button"
        accessibilityLabel={[deadline ? `Prazo: ${entry.title}` : entry.title || 'Nova tarefa', span, entry.done ? 'feita' : null].filter(Boolean).join(', ')}
        style={(state) => {
          const hovered = (state as { hovered?: boolean }).hovered && !open;
          // Um prazo passado é vermelho e um por vir é âmbar, seja de que área for;
          // o resto leva a cor da área, com um filete à esquerda como as que têm hora.
          const look = open
            ? { backgroundColor: c.accent, borderColor: c.accent }
            : entry.overdue
              ? { backgroundColor: hovered ? c.overdueFillHover : c.overdueFill, borderColor: c.overdueBorder }
              : deadline && !entry.done
                ? { backgroundColor: hovered ? c.deadlineFillHover : c.deadlineFill, borderColor: c.deadlineBorder }
                : entry.color
                  ? {
                      backgroundColor: withAlpha(entry.color, (c.dark ? 0.16 : 0.1) + (hovered ? 0.08 : 0)),
                      borderColor: withAlpha(entry.color, hovered ? 0.5 : c.dark ? 0.34 : 0.3),
                      borderLeftColor: entry.color,
                    }
                  : { backgroundColor: hovered ? c.well : c.surface, borderColor: hovered ? c.borderHover : c.border };
          const bar = !open && !entry.overdue && !(deadline && !entry.done) && !!entry.color;
          return [styles.chip, bar && styles.bar, smooth, look, { opacity: dragging ? 0.35 : entry.done && !open ? 0.58 : 1 }];
        }}>
        {deadline ? <Flag entry={entry} light={open} /> : <View style={styles.lead}><Ring entry={entry} light={open} /></View>}
        <View style={styles.body}>
          <View style={styles.titleRow}>
            <Text
              variant="control"
              color={title}
              numberOfLines={compact ? 1 : 2}
              style={[styles.title, entry.done && styles.done, !entry.title && !open && { color: c.textTertiary }]}>
              {entry.title || 'Nova tarefa'}
            </Text>
            {compact && span && <Text variant="small" color={soft} style={[styles.meta, styles.time, tabular]}>{clock(entry.minutes!)}</Text>}
            {entry.due && !deadline && <Icon name="flag" size={10} color={open ? 'onAccent' : entry.overdue ? 'danger' : 'statusReview'} />}
          </View>
          {meta.length > 0 && <View style={styles.metaRow}>{meta}</View>}
        </View>
      </Pressable>
    </GestureDetector>
  );
}

/** A altura de uma entrada de uma linha só (`compact`), como nas células do mês. */
export const CHIP_HEIGHT = 27;

const styles = StyleSheet.create({
  // 5 por 7 de folga dentro do contorno de 1, cantos de 6.
  chip: { minHeight: CHIP_HEIGHT, flexDirection: 'row', alignItems: 'flex-start', gap: 6, paddingVertical: 5, paddingHorizontal: 7, borderRadius: radius.sm, borderWidth: 1 },
  /** Com a cor da área: o filete de 3 à esquerda, e a folga a descontar. */
  bar: { borderLeftWidth: 3, paddingLeft: 5 },
  lead: { paddingTop: 1 },
  flag: { width: 14, height: 14, marginTop: 1, alignItems: 'center', justifyContent: 'center' },
  body: { flex: 1, minWidth: 0, gap: 2 },
  titleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 4 },
  title: { flexShrink: 1, flexGrow: 1 },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 6, rowGap: 2 },
  meta: { fontSize: 10, lineHeight: 12 },
  folder: { flexDirection: 'row', alignItems: 'center', gap: 4, maxWidth: '100%' },
  dot: { width: 5, height: 5, borderRadius: 2.5 },
  time: { flexShrink: 0, lineHeight: 15 },
  done: { textDecorationLine: 'line-through' },
  ring: { width: 14, height: 14, borderRadius: 7, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
});
