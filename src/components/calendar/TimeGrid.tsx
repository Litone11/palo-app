import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View, type GestureResponderEvent, type PointerEvent, type ScrollViewInstance, type ViewInstance } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';

import { addDays, isWeekend, sameDay, startOfDay } from '@/lib/dates';
import { haptic } from '@/lib/haptics';
import { useStore } from '@/lib/store';
import { useTaskNotes } from '@/lib/taskNotes';
import { webData } from '@/lib/web';
import { elevation, radius, tabular, withAlpha } from '@/theme/tokens';
import { useColors } from '@/theme/theme';
import { Icon, Text } from '@/ui';
import { NoteLink } from '@/components/NoteLink';

import { EventChip, RESIZE_EDGE, Ring, useEntryGesture } from './Chip';
import { measure, rectNow, useCalendar, type Rect, type Target } from './context';
import { clicks, clock, dayKey, daysBetween, DEFAULT_SPAN, layoutTimed, useCalendarDays, type Entry } from './model';

export const HOUR = 52;
const GUTTER = 54;
const SNAP = 15;
const TOP = 10;
const ALL_DAY_ROWS = 3;
const DOUBLE_MS = 500;
const weekdayShort = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
/** O nome do dia em maiúsculas pequenas, como nos cabeçalhos de tabela. */
const caps = { textTransform: 'uppercase', letterSpacing: 0.44 } as const;
const weekdayLong = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const web = Platform.OS === 'web';
// Cada dia é um ponto de encaixe do scroll horizontal.
const snapStart = web ? ({ scrollSnapAlign: 'start' } as object) : null;
const smooth = web ? ({ transitionProperty: 'background-color, box-shadow, opacity', transitionDuration: '120ms' } as object) : null;
// O cabeçalho e o "dia todo" andam por transformação, não por scroll. Na web,
// "clip" em vez de "hidden": sem isto o browser rolava a faixa ao focar uma
// tarefa (ao abri-la), e o "dia todo" ficava dias ao lado das horas.
const clip = web ? ({ overflow: 'clip' } as object) : null;

/** Quantos dias há de cada lado do que se vê; perto da ponta, a janela anda. */
const WINDOW_DAYS = 70;

/**
 * Os dias lado a lado, com as horas: a semana (sete colunas à vista) ou um
 * dia só. Os dias correm na horizontal, sem fim, e encaixam ao dia: o que
 * está à vista diz ao calendário onde se está (título, mês pequeno). Em cima,
 * o que é para o dia todo; por baixo, as horas, com as tarefas que têm hora no
 * sítio delas, do tamanho do que duram, e uma linha a marcar o agora.
 * Arrastar num espaço vazio marca uma tarefa nova com essa duração; dois
 * cliques marcam uma hora. As tarefas arrastam-se entre dias e horas, de
 * quarto em quarto de hora, e esticam-se pelo fundo.
 */
export function TimeGrid({ anchor, count, scrollRef, onVisible }: { anchor: Date; count: 1 | 7; scrollRef: { current: number | null }; onVisible: (first: Date) => void }) {
  const c = useColors();
  const { selected, select, create, openDay, drag, registerGrid, hidden } = useCalendar();
  const dayOf = useCalendarDays(hidden);
  const today = startOfDay(new Date());
  const now = useNow();
  const scroller = useRef<ScrollViewInstance>(null);
  const hscroll = useRef<ScrollViewInstance>(null);
  const allDayRef = useRef<ViewInstance>(null);
  const rects = useRef<{ allDay: Rect | null; hours: Rect | null }>({ allDay: null, hours: null });
  const scrollY = useRef(0);
  const scrollX = useRef(0);
  const sx = useSharedValue(0);
  const lastTap = useRef<{ key: string; at: number } | null>(null);
  const settle = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [expanded, setExpanded] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [width, setWidth] = useState(0);
  const single = count === 1;
  const span = WINDOW_DAYS * 2 + count;
  const [base, setBase] = useState(() => addDays(startOfDay(anchor), -WINDOW_DAYS));
  const days = Array.from({ length: span }, (_, i) => addDays(base, i));
  const colWidth = width > GUTTER ? (width - GUTTER) / count : 0;
  // O primeiro dia à vista, tal como foi dito ao calendário.
  const shown = useRef(startOfDay(anchor));
  const geometry = useRef({ base, colWidth });
  useLayoutEffect(() => {
    geometry.current = { base, colWidth };
  });

  // Ao montar, ao mudar a largura ou ao a janela andar: põe à vista o dia certo, sem animação.
  useLayoutEffect(() => {
    if (!colWidth) return;
    const x = daysBetween(base, shown.current) * colWidth;
    scrollX.current = x;
    sx.set(x);
    hscroll.current?.scrollTo({ x, animated: false });
  }, [base, colWidth, sx]);

  // Setas, Hoje ou o mês pequeno: desliza até lá (ou a janela vem ter com o dia).
  const anchorKey = dayKey(anchor);
  useEffect(() => {
    const [y, m, d] = anchorKey.split('-').map(Number);
    const day = new Date(y, m, d);
    if (sameDay(day, shown.current)) return;
    shown.current = day;
    const { base: b, colWidth: w } = geometry.current;
    const i = daysBetween(b, day);
    if (i < count || i > span - 2 * count) setBase(addDays(day, -WINDOW_DAYS));
    else hscroll.current?.scrollTo({ x: i * w, animated: true });
  }, [anchorKey, count, span]);

  const onHScroll = (x: number) => {
    scrollX.current = x;
    sx.set(x);
    if (!colWidth) return;
    const i = Math.max(0, Math.min(span - count, Math.round(x / colWidth)));
    const day = days[i];
    if (!sameDay(day, shown.current)) {
      shown.current = day;
      onVisible(day);
    }
    // Parado perto da ponta, a janela anda para o dia ficar ao meio.
    clearTimeout(settle.current);
    settle.current = setTimeout(() => {
      if (i < count * 3 || i > span - count * 4) setBase(addDays(day, -WINDOW_DAYS));
    }, 250);
  };
  useEffect(() => () => clearTimeout(settle.current), []);

  useEffect(() => {
    // O dia por baixo de um ponto, contando o que já se andou na horizontal.
    const dayAt = (x: number, r: Rect) => {
      const { base: b, colWidth: w } = geometry.current;
      const rel = x - r.x - GUTTER;
      if (!w || rel < 0 || rel > r.width - GUTTER) return null;
      return addDays(b, Math.floor((rel + scrollX.current) / w));
    };
    registerGrid({
      prepare: () => {
        const allDay = rectNow(allDayRef.current);
        // A janela das horas, não o conteúdo: o deslocamento conta-se à parte.
        const hours = rectNow(scroller.current);
        if (allDay && hours) rects.current = { allDay, hours };
        else return Promise.all([measure(allDayRef.current), measure(scroller.current)]).then(([a, h]) => void (rects.current = { allDay: a, hours: h }));
      },
      hit: (x, y, top) => {
        const { allDay, hours } = rects.current;
        if (allDay && y >= allDay.y && y < allDay.y + allDay.height) {
          const day = dayAt(x, allDay);
          return day ? { day, minutes: null } : null;
        }
        if (hours && y >= hours.y && y < hours.y + hours.height) {
          const day = dayAt(x, hours);
          if (!day) return null;
          // Conta o topo da tarefa, não o rato: fica onde se vê a largar.
          const raw = ((top - hours.y + scrollY.current - TOP) / HOUR) * 60;
          const minutes = Math.max(0, Math.min(24 * 60 - SNAP, Math.round(raw / SNAP) * SNAP));
          return { day, minutes };
        }
        return null;
      },
    });
    return () => registerGrid(null);
  }, [registerGrid]);

  // Abre onde se estava; da primeira vez, um pouco antes da hora atual.
  useEffect(() => {
    const y = scrollRef.current ?? Math.max(0, (Math.min(now.getHours(), 15) - 1.5) * HOUR);
    scrollY.current = y;
    scroller.current?.scrollTo({ y, animated: false });
    // Só ao montar: o dia ou a semana nova chegam com a posição da anterior.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // O cabeçalho e o "dia todo" seguem as colunas, sem passar pelo React.
  const follow = useAnimatedStyle(() => ({ transform: [{ translateX: -sx.get() }] }));

  // No "dia todo", dois cliques criam lá uma tarefa sem hora.
  const tapAllDay = (d: Date, e: GestureResponderEvent) => {
    const key = dayKey(d);
    const at = e.timeStamp;
    const n = clicks(e);
    const double = n ? n === 2 : lastTap.current?.key === key && at - lastTap.current.at < DOUBLE_MS;
    lastTap.current = double ? null : { key, at };
    select(d);
    if (double) measure(e.currentTarget).then((r) => create(d, null, r));
  };

  // A altura do "dia todo" mede-se pelos dias à vista, não pela janela toda.
  const firstShown = Math.max(0, Math.min(span - count, daysBetween(base, anchor)));
  const allDay = days.map((d) => dayOf(d).allDay);
  const tallest = Math.max(0, ...allDay.slice(firstShown, firstShown + count).map((a) => a.length));
  const limit = single ? 6 : ALL_DAY_ROWS;
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const nowTop = TOP + (nowMinutes / 60) * HOUR;
  const preview = drag && drag.target?.minutes != null ? drag.target : null;
  const todayShown = days.slice(firstShown, firstShown + count).some((d) => sameDay(d, today));
  const stripWidth = span * colWidth;

  return (
    <View style={styles.root} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {/* Os dias. */}
      <View style={[styles.head, { borderBottomColor: c.border }]}>
        <View style={[styles.gutterEdge, { borderRightColor: c.border }]} />
        <View style={[styles.strip, clip]}>
          <Animated.View style={[styles.stripRow, { width: stripWidth }, follow]}>
            {days.map((d) => {
              const isToday = sameDay(d, today);
              const isSelected = sameDay(d, selected) && !single;
              return (
                <Pressable
                  key={d.toISOString()}
                  onPress={() => select(d)}
                  style={[styles.dayHead, single && styles.dayHeadSingle, { width: colWidth, borderRightColor: c.gridLine }, !single && isWeekend(d) && { backgroundColor: c.weekend }]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isSelected }}
                  accessibilityLabel={`${weekdayLong[d.getDay()]} ${d.getDate()}`}>
                  {/* Hoje por cima do tom do fim de semana, para um sábado continuar a parecer sábado. */}
                  {isToday && <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: c.todayHead }]} />}
                  {/* O nome à esquerda, o número à direita; hoje num círculo azul. */}
                  <Text variant="label" color={isToday ? 'accentText' : 'textQuaternary'} style={caps}>
                    {single ? weekdayLong[d.getDay()] : weekdayShort[d.getDay()]}
                  </Text>
                  <View style={[styles.dayNum, isToday ? { backgroundColor: c.accent } : isSelected && { backgroundColor: c.well }]}>
                    <Text
                      variant="rowStrong"
                      color={isToday ? 'onAccent' : isSelected ? 'text' : 'textSecondary'}
                      maxFontSizeMultiplier={1.2}
                      style={[tabular, styles.dayNumText, isToday && { fontWeight: '600' }]}>
                      {d.getDate()}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </Animated.View>
        </View>
      </View>

      {/* O dia todo. */}
      <View
        ref={allDayRef}
        style={[
          styles.allDay,
          { borderBottomColor: c.border, backgroundColor: c.allDay },
          scrolled && { ...elevation(1, c), shadowOpacity: c.dark ? 0.35 : 0.05 },
        ]}>
        <View style={[styles.allDayLabel, { borderRightColor: c.border }]}>
          <Text variant="small" color="textQuaternary" style={styles.allDayText}>{'dia\ntodo'}</Text>
          {tallest > limit && (
            <Pressable onPress={() => setExpanded((v) => !v)} hitSlop={6} accessibilityLabel={expanded ? 'Mostrar menos' : 'Mostrar tudo'} accessibilityRole="button">
              <Icon name={expanded ? 'chevron-up' : 'chevron-down'} size={12} color="textTertiary" />
            </Pressable>
          )}
        </View>
        <View style={[styles.strip, clip]}>
          <Animated.View style={[styles.stripRow, { width: stripWidth }, follow]}>
            {days.map((d, i) => {
              const entries = allDay[i];
              const overflow = !expanded && entries.length > limit;
              const visible = overflow ? entries.slice(0, limit) : entries;
              const target = drag?.target && drag.target.minutes === null && sameDay(drag.target.day, d);
              const isToday = sameDay(d, today);
              return (
                <Pressable
                  key={d.toISOString()}
                  onPress={(e) => tapAllDay(d, e)}
                  {...webData({ day: dayKey(d) })}
                  style={[
                    styles.allDayCell,
                    { width: colWidth, borderRightColor: c.gridLine },
                    !single && isWeekend(d) && { backgroundColor: c.weekend },
                    target && { backgroundColor: c.selected },
                  ]}>
                  {isToday && !single && <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: c.todayAllDay }]} />}
                  {visible.map((e) => <EventChip key={e.key} entry={e} />)}
                  {overflow && (
                    <Pressable onPress={(ev) => measure(ev.currentTarget).then((r) => openDay(d, r))} style={(state) => [styles.more, (state as { hovered?: boolean }).hovered && { backgroundColor: c.hover }]}>
                      <Text variant="control" color="textSecondary">{`+${entries.length - limit}`}</Text>
                    </Pressable>
                  )}
                </Pressable>
              );
            })}
          </Animated.View>
        </View>
      </View>

      {/* As horas: na vertical corre o dia, na horizontal correm os dias. */}
      <ScrollView
        ref={scroller}
        style={styles.scroll}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        onScroll={(e) => {
          scrollY.current = e.nativeEvent.contentOffset.y;
          scrollRef.current = scrollY.current;
          const past = scrollY.current > 2;
          if (past !== scrolled) setScrolled(past);
        }}>
        <View style={{ height: 24 * HOUR + TOP * 2, flexDirection: 'row' }}>
          <View style={[styles.gutterEdge, { borderRightColor: c.border }]}>
            {Array.from({ length: 24 }, (_, h) =>
              h > 0 && !(todayShown && Math.abs(nowMinutes - h * 60) < 14) ? (
                <View key={h} pointerEvents="none" style={[styles.hourLabel, { top: TOP + h * HOUR }]}>
                  <Text variant="small" color="textQuaternary" style={[styles.hourText, tabular]}>{clock(h * 60)}</Text>
                </View>
              ) : null,
            )}
            {/* A hora certa na margem, numa etiqueta vermelha. */}
            {todayShown && (
              <View pointerEvents="none" style={[styles.nowLabel, { top: nowTop - 7.5 }]}>
                <View style={[styles.nowPill, { backgroundColor: c.dangerFill }]}>
                  <Text variant="badge" color="onDanger" style={[styles.nowText, tabular]}>{clock(nowMinutes)}</Text>
                </View>
              </View>
            )}
          </View>
          <ScrollView
            ref={hscroll}
            horizontal
            style={[styles.hscroll, web && ({ scrollSnapType: 'x mandatory' } as object)]}
            scrollEventThrottle={16}
            showsHorizontalScrollIndicator={false}
            onScroll={(e) => onHScroll(e.nativeEvent.contentOffset.x)}>
            <View style={{ width: stripWidth, height: 24 * HOUR + TOP * 2 }}>
              {/* Hoje num azul quase nada e o fim de semana num tom ao lado, por baixo
                  das linhas, para a grelha se ver em todo o lado. */}
              <View pointerEvents="none" style={styles.tints}>
                {days.map((d) => (
                  <View key={d.toISOString()} style={{ width: colWidth, backgroundColor: !single && isWeekend(d) ? c.weekend : 'transparent' }}>
                    {!single && sameDay(d, today) && <View style={{ flex: 1, backgroundColor: c.todayTrack }} />}
                  </View>
                ))}
              </View>
              {/* Uma linha por hora, leve; sem meias horas. */}
              {Array.from({ length: 25 }, (_, h) => (
                <View key={h} pointerEvents="none" style={[styles.hourLine, { top: TOP + h * HOUR, backgroundColor: c.gridLine }]} />
              ))}
              <View style={[styles.columns, { top: TOP }]}>
                {colWidth > 0 &&
                  days.map((d) => (
                    <DayColumn
                      key={d.toISOString()}
                      day={d}
                      width={colWidth}
                      timed={dayOf(d).timed}
                      single={single}
                      isToday={sameDay(d, today)}
                      nowTop={nowTop}
                      preview={preview && sameDay(preview.day, d) ? preview : null}
                    />
                  ))}
              </View>
            </View>
          </ScrollView>
        </View>
      </ScrollView>
    </View>
  );
}

type Draft = { start: number; end: number };

/**
 * Uma coluna de horas de um dia. Carregar num espaço vazio e arrastar marca
 * uma tarefa nova do tamanho arrastado (de quarto em quarto de hora); ao
 * largar abre-se para lhe dar nome. Dois cliques marcam uma hora.
 */
function DayColumn({ day, width, timed, single, isToday, nowTop, preview }: { day: Date; width: number; timed: Entry[]; single: boolean; isToday: boolean; nowTop: number; preview: Target | null }) {
  const c = useColors();
  const { select, create, drag } = useCalendar();
  const placed = layoutTimed(timed);
  const [draft, setDraft] = useState<Draft | null>(null);
  const pending = useRef<{ y: number; anchor: number; rect: Rect; draft: Draft | null } | null>(null);
  const lastTap = useRef(-Infinity);

  const minutesAt = (y: number, r: Rect) => Math.max(0, Math.min(24 * 60, ((y - r.y) / HOUR) * 60));
  const rectFor = (r: Rect, d: Draft) => ({ x: r.x, y: r.y + (d.start / 60) * HOUR, width: r.width, height: ((d.end - d.start) / 60) * HOUR });

  const down = (e: PointerEvent) => {
    // Só no vazio: em cima de uma tarefa quem manda é ela.
    if (e.target !== e.currentTarget || (e.nativeEvent.button ?? 0) !== 0 || drag) return;
    const rect = rectNow(e.currentTarget);
    if (!rect) return;
    const y = e.nativeEvent.clientY;
    pending.current = { y, anchor: Math.floor(minutesAt(y, rect) / SNAP) * SNAP, rect, draft: null };
    try {
      (e.currentTarget as unknown as Element).setPointerCapture?.(e.nativeEvent.pointerId);
    } catch {
      // Sem captura, o arrasto acaba ao sair da coluna; não faz mal.
    }
  };
  const move = (e: PointerEvent) => {
    const p = pending.current;
    if (!p) return;
    const y = e.nativeEvent.clientY;
    if (!p.draft && Math.abs(y - p.y) < 4) return;
    const now = minutesAt(y, p.rect);
    // Para baixo estica o fim; para cima, o início. Nunca menos de um quarto de hora.
    const next = now >= p.anchor
      ? { start: p.anchor, end: Math.min(24 * 60, Math.max(p.anchor + SNAP, Math.ceil(now / SNAP) * SNAP)) }
      : { start: Math.floor(now / SNAP) * SNAP, end: p.anchor + SNAP };
    if (p.draft && p.draft.start === next.start && p.draft.end === next.end) return;
    p.draft = next;
    setDraft(next);
  };
  const up = (e: PointerEvent) => {
    const p = pending.current;
    pending.current = null;
    if (!p) return;
    if (p.draft) {
      const d = p.draft;
      setDraft(null);
      haptic('tap');
      create(day, d.start, rectFor(p.rect, d), d.end - d.start);
      return;
    }
    select(day);
    const at = e.timeStamp;
    if (at - lastTap.current < DOUBLE_MS) {
      lastTap.current = -Infinity;
      const d = { start: Math.floor(p.anchor / 30) * 30, end: Math.floor(p.anchor / 30) * 30 + 60 };
      create(day, d.start, rectFor(p.rect, d), 60);
    } else lastTap.current = at;
  };
  const cancel = () => {
    pending.current = null;
    setDraft(null);
  };

  return (
    <View
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={cancel}
      style={[styles.column, { width, borderRightColor: c.gridLine }, snapStart]}>
      {timed.map((e) => (
        <TimedBlock key={e.key} entry={e} slot={placed.get(e.key)!} wide={single} />
      ))}
      {draft && (
        <View pointerEvents="none" style={[styles.block, styles.blockTall, blockBox(draft.start, draft.end - draft.start), { left: 0, right: 0, backgroundColor: c.eventHover, borderColor: c.eventBorderHover, borderLeftColor: c.accentText, zIndex: 5 }]}>
          <Text variant="control" numberOfLines={1} style={styles.blockTitle}>Nova tarefa</Text>
          <Text variant="small" color="eventTime" numberOfLines={1} style={[styles.blockRange, tabular]}>{range(draft.start, draft.end - draft.start)}</Text>
        </View>
      )}
      {preview && drag && <Preview minutes={preview.minutes!} span={drag.entry.span ?? DEFAULT_SPAN} title={drag.entry.title} />}
      {isToday && (
        <View pointerEvents="none" style={[styles.now, { top: nowTop - TOP }]}>
          <View style={[styles.nowDot, { backgroundColor: c.danger }]} />
          <View style={[styles.nowLine, { backgroundColor: c.danger }]} />
        </View>
      )}
    </View>
  );
}

/** Onde fica e que altura tem uma tarefa na grelha. */
const blockBox = (minutes: number, span: number) => ({ top: (minutes / 60) * HOUR + 1, height: Math.max(20, (span / 60) * HOUR - 2) });
/** "10:00–11:30". */
const range = (minutes: number, span: number) => `${clock(minutes)}–${clock(Math.min(24 * 60, minutes + span))}`;
/** Abaixo disto, a tarefa é uma linha só: o nome e a hora lado a lado. */
const TALL = 36;

/**
 * Uma tarefa com hora, no sítio dela e da altura do que dura. As que se tocam
 * dividem a largura. Pelo fundo estica-se, de quarto em quarto de hora.
 */
function TimedBlock({ entry, slot, wide }: { entry: Entry; slot: { col: number; cols: number }; wide: boolean }) {
  const c = useColors();
  const store = useStore();
  const base = entry.span ?? DEFAULT_SPAN;
  const [stretch, setStretch] = useState<number | null>(null);
  const resize = (dy: number, done: boolean) => {
    const next = Math.max(SNAP, Math.min(24 * 60 - entry.minutes!, Math.round((base + (dy / HOUR) * 60) / SNAP) * SNAP));
    if (!done) {
      if (next !== stretch) setStretch(next);
      return;
    }
    setStretch(null);
    if (next !== base) {
      haptic('drop');
      store.updateTask(entry.task.id, { duration: next });
    }
  };
  const { ref, pan, press, dragging, open } = useEntryGesture(entry, resize);
  const span = stretch ?? base;
  const box = blockBox(entry.minutes!, span);
  const tall = box.height >= TALL;
  const fg = open ? 'onAccent' : entry.done ? 'doneText' : 'text';
  // Com área, a cor dela; sem área, o azul de sempre.
  const area = entry.color;
  const soft = open ? 'onAccent' : area ? 'textSecondary' : 'eventTime';
  const folder = entry.task.folder_id;
  const note = useTaskNotes()(entry.task);
  const title = (
    <Text variant="control" color={fg} numberOfLines={tall ? Math.max(1, Math.floor((box.height - 25) / 15)) : 1} style={[styles.blockTitle, entry.done && styles.done]}>
      {entry.title || 'Nova tarefa'}
      {wide && folder ? <Text variant="control" color={open ? 'onAccent' : 'textTertiary'} style={styles.blockFolder}><FolderName id={folder} /></Text> : null}
    </Text>
  );
  return (
    <GestureDetector gesture={pan}>
      <Pressable
        ref={ref}
        onPress={press}
        accessibilityRole="button"
        accessibilityLabel={`${entry.title || 'Nova tarefa'}, ${range(entry.minutes!, span)}${entry.done ? ', feita' : ''}`}
        style={(state) => {
          const hovered = (state as { hovered?: boolean }).hovered;
          return [
            styles.block,
            tall && styles.blockTall,
            smooth,
            box,
            {
              // As que se tocam dividem a coluna; cada uma com 4 de folga de cada lado.
              left: `${(slot.col / slot.cols) * 100}%`,
              right: `${(1 - (slot.col + 1) / slot.cols) * 100}%`,
              backgroundColor: open ? c.accent : area ? withAlpha(area, (c.dark ? 0.18 : 0.12) + (hovered ? 0.08 : 0)) : hovered ? c.eventHover : c.event,
              borderColor: open ? c.accent : area ? withAlpha(area, hovered ? 0.52 : c.dark ? 0.36 : 0.32) : hovered ? c.eventBorderHover : c.eventBorder,
              borderLeftColor: open ? c.accent : (area ?? c.accentText),
              opacity: dragging ? 0.3 : entry.done && !open ? 0.55 : 1,
            },
            (open || stretch !== null) && elevation(1, c),
            stretch !== null && { zIndex: 4 },
          ];
        }}>
        {tall ? (
          <>
            <View style={styles.blockHead}>
              <View style={{ paddingTop: 1 }}><Ring entry={entry} light={open} /></View>
              {title}
            </View>
            <View style={styles.blockFoot}>
              <Text variant="small" color={soft} numberOfLines={1} style={[styles.blockRange, tabular, { flexShrink: 0, paddingLeft: 0 }]}>{range(entry.minutes!, span)}</Text>
              {note && <NoteLink note={note} color={soft} />}
            </View>
          </>
        ) : (
          <>
            <Ring entry={entry} light={open} />
            {title}
            <Text variant="small" color={soft} style={[styles.blockTime, tabular]}>{wide ? range(entry.minutes!, span) : clock(entry.minutes!)}</Text>
          </>
        )}
        {/* O fundo, por onde se estica. */}
        <View style={[styles.handle, web && ({ cursor: 'ns-resize' } as object)]} />
      </Pressable>
    </GestureDetector>
  );
}

/** Na vista de um dia há espaço para dizer de que projeto é. */
function FolderName({ id }: { id: string }) {
  const name = useStore().folders.find((f) => f.id === id)?.name;
  return name ? `  ·  ${name}` : null;
}

/** Onde a tarefa arrastada vai ficar, já encaixada no quarto de hora. */
function Preview({ minutes, span, title }: { minutes: number; span: number; title: string }) {
  const c = useColors();
  const box = blockBox(minutes, span);
  const tall = box.height >= TALL;
  return (
    <View
      pointerEvents="none"
      style={[styles.block, tall && styles.blockTall, box, { left: 0, right: 0, backgroundColor: c.raised, borderColor: c.eventBorderHover, borderLeftColor: c.accentText, zIndex: 5, ...elevation(2, c) }]}>
      <Text variant="control" numberOfLines={1} style={[styles.blockTitle, !tall && { flex: 1 }]}>{title || 'Nova tarefa'}</Text>
      <Text variant="small" color="eventTime" style={[tall ? styles.blockRange : styles.blockTime, tabular]}>{range(minutes, span)}</Text>
    </View>
  );
}

/** A hora atual, refrescada a cada minuto certo. */
function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let interval: ReturnType<typeof setInterval> | undefined;
    const timeout = setTimeout(() => {
      setNow(new Date());
      interval = setInterval(() => setNow(new Date()), 60_000);
    }, 60_000 - (new Date().getTime() % 60_000));
    return () => {
      clearTimeout(timeout);
      if (interval) clearInterval(interval);
    };
  }, []);
  return now;
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  head: { flexDirection: 'row', borderBottomWidth: 1 },
  /** A margem das horas, com a linha que a separa dos dias. */
  gutterEdge: { width: GUTTER, borderRightWidth: 1 },
  strip: { flex: 1, overflow: 'hidden' },
  stripRow: { flexDirection: 'row' },
  hscroll: { flex: 1 },
  tints: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, flexDirection: 'row' },
  hourLabel: { position: 'absolute', left: 0, width: GUTTER, paddingRight: 8, alignItems: 'flex-end' },
  dayHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6, paddingVertical: 9, paddingHorizontal: 10, borderRightWidth: 1 },
  dayHeadSingle: { justifyContent: 'flex-start', gap: 8 },
  dayNum: { minWidth: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  dayNumText: { lineHeight: 16 },
  allDay: { flexDirection: 'row', borderBottomWidth: 1, zIndex: 2 },
  allDayLabel: { width: GUTTER, borderRightWidth: 1, paddingTop: 8, paddingBottom: 8, paddingLeft: 4, paddingRight: 8, alignItems: 'flex-end', gap: 4 },
  allDayText: { fontSize: 10, lineHeight: 12.5, fontWeight: '500', textAlign: 'right' },
  allDayCell: { borderRightWidth: 1, padding: 6, gap: 4, minHeight: 52 },
  hourText: { fontSize: 10.5, lineHeight: 13, marginTop: -6.5 },
  scroll: { flex: 1 },
  hourLine: { position: 'absolute', left: 0, right: 0, height: 1 },
  columns: { position: 'absolute', left: 0, right: 0, bottom: TOP, flexDirection: 'row' },
  column: { borderRightWidth: 1 },
  // A tarefa com hora: azul transparente, contorno fino e um filete à esquerda.
  block: { position: 'absolute', flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: radius.sm, borderWidth: 1, borderLeftWidth: 3, paddingLeft: 7, paddingRight: 7, overflow: 'hidden', marginLeft: 4, marginRight: 4 },
  blockTall: { flexDirection: 'column', alignItems: 'stretch', justifyContent: 'flex-start', gap: 1, paddingTop: 5 },
  blockHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
  blockTitle: { lineHeight: 14.5, flexShrink: 1 },
  blockRange: { fontSize: 10, lineHeight: 12, paddingLeft: 20 },
  handle: { position: 'absolute', left: 0, right: 0, bottom: 0, height: RESIZE_EDGE },
  blockFolder: { fontWeight: '400' },
  blockFoot: { flexDirection: 'row', alignItems: 'center', gap: 6, minWidth: 0, paddingLeft: 20 },
  blockTime: { fontSize: 10, lineHeight: 12, marginLeft: 'auto', flexShrink: 0 },
  done: { textDecorationLine: 'line-through' },
  now: { position: 'absolute', left: -4, right: 0, height: 8, marginTop: -4, flexDirection: 'row', alignItems: 'center', zIndex: 6 },
  nowDot: { width: 8, height: 8, borderRadius: 4 },
  nowLine: { flex: 1, height: 1.5 },
  nowLabel: { position: 'absolute', left: 0, width: GUTTER, alignItems: 'flex-end', paddingRight: 5, zIndex: 7 },
  nowPill: { paddingHorizontal: 4, height: 15, borderRadius: 4, justifyContent: 'center' },
  nowText: { fontSize: 9.5, lineHeight: 12 },
  more: { height: 22, justifyContent: 'center', paddingHorizontal: 7, borderRadius: radius.sm, alignSelf: 'flex-start' },
});
