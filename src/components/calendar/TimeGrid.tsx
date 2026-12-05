import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View, type GestureResponderEvent, type ScrollViewInstance, type ViewInstance } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';

import { sameDay, startOfDay } from '@/lib/dates';
import { useStore } from '@/lib/store';
import { elevation, radius, tabular } from '@/theme/tokens';
import { useColors } from '@/theme/theme';
import { Icon, Text } from '@/ui';

import { CHIP_HEIGHT, EventChip, Ring, useEntryGesture } from './Chip';
import { measure, rectNow, useCalendar, type Rect } from './context';
import { clock, dayKey, layoutTimed, useCalendarDays, type Entry } from './model';

export const HOUR = 60;
/** Uma tarefa não tem duração: ocupa meia hora na grelha. */
const SPAN = 30;
const GUTTER = 60;
const SNAP = 15;
const TOP = 10;
const ALL_DAY_ROWS = 3;
const DOUBLE_MS = 350;
const weekdayShort = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const weekdayLong = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const web = Platform.OS === 'web';
const smooth = web ? ({ transitionProperty: 'background-color, box-shadow, opacity', transitionDuration: '120ms' } as object) : null;

/**
 * Os dias lado a lado, com as horas: a semana (sete colunas) ou um dia só.
 * Em cima, o que é para o dia todo; por baixo, as horas, com as tarefas que
 * têm hora no sítio delas e uma linha a marcar o agora. Passar o rato numa
 * meia hora mostra-a; dois cliques criam lá uma tarefa. As tarefas
 * arrastam-se entre dias e horas, de quarto em quarto de hora, e entre a
 * grelha e o "dia todo".
 */
export function TimeGrid({ days, scrollRef }: { days: Date[]; scrollRef: { current: number | null } }) {
  const c = useColors();
  const { selected, select, create, openDay, drag, registerGrid } = useCalendar();
  const dayOf = useCalendarDays();
  const today = startOfDay(new Date());
  const now = useNow();
  const scroller = useRef<ScrollViewInstance>(null);
  const allDayRef = useRef<ViewInstance>(null);
  const rects = useRef<{ allDay: Rect | null; hours: Rect | null }>({ allDay: null, hours: null });
  const scrollY = useRef(0);
  const lastTap = useRef<{ key: string; at: number } | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const single = days.length === 1;

  const first = days[0].getTime();
  const count = days.length;
  useEffect(() => {
    const cols = Array.from({ length: count }, (_, i) => new Date(new Date(first).getFullYear(), new Date(first).getMonth(), new Date(first).getDate() + i));
    const column = (x: number, r: Rect) => Math.floor(((x - r.x - GUTTER) / (r.width - GUTTER)) * count);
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
          const col = column(x, allDay);
          return col >= 0 && col < count ? { day: cols[col], minutes: null } : null;
        }
        if (hours && y >= hours.y && y < hours.y + hours.height) {
          const col = column(x, hours);
          if (col < 0 || col >= count) return null;
          // Conta o topo da tarefa, não o rato: fica onde se vê a largar.
          const raw = ((top - hours.y + scrollY.current - TOP) / HOUR) * 60;
          const minutes = Math.max(0, Math.min(24 * 60 - SNAP, Math.round(raw / SNAP) * SNAP));
          return { day: cols[col], minutes };
        }
        return null;
      },
    });
    return () => registerGrid(null);
  }, [first, count, registerGrid]);

  // Abre onde se estava; da primeira vez, um pouco antes da hora atual.
  useEffect(() => {
    const y = scrollRef.current ?? Math.max(0, (Math.min(now.getHours(), 15) - 1.5) * HOUR);
    scrollY.current = y;
    scroller.current?.scrollTo({ y, animated: false });
    // Só ao montar: o dia ou a semana nova chegam com a posição da anterior.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const tapSlot = (d: Date, minutes: number | null, e: GestureResponderEvent) => {
    // Nas horas, um clique chega: o "+ 10:30" que o rato mostra cria ali a tarefa.
    if (minutes !== null) {
      select(d);
      measure(e.currentTarget).then((r) => create(d, minutes, r));
      return;
    }
    const key = `${dayKey(d)}:${minutes}`;
    const at = e.timeStamp;
    const double = lastTap.current?.key === key && at - lastTap.current.at < DOUBLE_MS;
    lastTap.current = double ? null : { key, at };
    select(d);
    if (double) measure(e.currentTarget).then((r) => create(d, minutes, r));
  };

  const allDay = days.map((d) => dayOf(d).allDay);
  const tallest = Math.max(0, ...allDay.map((a) => a.length));
  const limit = single ? 6 : ALL_DAY_ROWS;
  const shownRows = expanded ? tallest : Math.min(tallest, limit);
  const allDayHeight = Math.max(1, shownRows + (tallest > limit && !expanded ? 1 : 0)) * (CHIP_HEIGHT + 2) + 10;
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const nowTop = TOP + (nowMinutes / 60) * HOUR;
  const preview = drag?.entry.task && drag.target?.minutes != null ? drag.target : null;
  const hasToday = days.some((d) => sameDay(d, today));

  return (
    <View style={styles.root}>
      {/* Os dias. */}
      <View style={styles.head}>
        <View style={{ width: GUTTER }} />
        {days.map((d) => {
          const isToday = sameDay(d, today);
          const isSelected = sameDay(d, selected) && !single;
          const weekend = d.getDay() === 0 || d.getDay() === 6;
          return (
            <Pressable
              key={d.toISOString()}
              onPress={() => select(d)}
              style={[styles.dayHead, single && styles.dayHeadSingle]}
              accessibilityRole="button"
              accessibilityState={{ selected: isSelected }}
              accessibilityLabel={`${weekdayLong[d.getDay()]} ${d.getDate()}`}>
              <Text variant="label" color={isToday ? 'text' : weekend ? 'textQuaternary' : 'textTertiary'} style={styles.dayName}>
                {single ? weekdayLong[d.getDay()] : weekdayShort[d.getDay()]}
              </Text>
              <View style={[styles.dayNum, isToday ? { backgroundColor: c.accent } : isSelected && { backgroundColor: c.well }]}>
                <Text variant="title" color={isToday ? 'onAccent' : weekend ? 'textTertiary' : 'text'} maxFontSizeMultiplier={1.2} style={[tabular, styles.dayNumText]}>
                  {d.getDate()}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </View>

      {/* O dia todo. */}
      <View
        ref={allDayRef}
        style={[
          styles.allDay,
          { borderColor: c.separator, minHeight: allDayHeight, backgroundColor: c.bg },
          scrolled && { ...elevation(1, c), shadowOpacity: c.dark ? 0.35 : 0.05 },
        ]}>
        <View style={[styles.gutter, styles.allDayLabel]}>
          <Text variant="meta" color="textTertiary" style={styles.gutterText}>dia todo</Text>
          {tallest > limit && (
            <Pressable onPress={() => setExpanded((v) => !v)} hitSlop={6} accessibilityLabel={expanded ? 'Mostrar menos' : 'Mostrar tudo'} accessibilityRole="button">
              <Icon name={expanded ? 'chevron-up' : 'chevron-down'} size={12} color="textTertiary" />
            </Pressable>
          )}
        </View>
        {days.map((d, i) => {
          const entries = allDay[i];
          const overflow = !expanded && entries.length > limit;
          const visible = overflow ? entries.slice(0, limit) : entries;
          const target = drag?.target && drag.target.minutes === null && sameDay(drag.target.day, d);
          const isToday = sameDay(d, today);
          return (
            <Pressable
              key={d.toISOString()}
              onPress={(e) => tapSlot(d, null, e)}
              style={[
                styles.allDayCell,
                { borderColor: c.separator },
                isToday && !single && { backgroundColor: c.hover },
                target && { backgroundColor: c.selected },
              ]}>
              {visible.map((e) => <EventChip key={e.key} entry={e} />)}
              {overflow && (
                <Pressable onPress={(ev) => measure(ev.currentTarget).then((r) => openDay(d, r))} style={(state) => [styles.more, (state as { hovered?: boolean }).hovered && { backgroundColor: c.hover }]}>
                  <Text variant="meta" color="textSecondary" style={styles.moreText}>{`+${entries.length - limit}`}</Text>
                </Pressable>
              )}
            </Pressable>
          );
        })}
      </View>

      {/* As horas. */}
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
        <View style={{ height: 24 * HOUR + TOP * 2 }}>
          {Array.from({ length: 24 }, (_, h) => (
            <View key={h} pointerEvents="none" style={[styles.hourLine, { top: TOP + h * HOUR }]}>
              <View style={styles.gutter}>
                {h > 0 && !(hasToday && Math.abs(nowMinutes - h * 60) < 14) && (
                  <Text variant="meta" color="textTertiary" style={[styles.gutterText, tabular, styles.hourText]}>{clock(h * 60)}</Text>
                )}
              </View>
              <View style={[styles.hairline, { backgroundColor: c.separator }]} />
            </View>
          ))}
          {/* As meias horas, mais leves. */}
          {Array.from({ length: 24 }, (_, h) => (
            <View key={`h${h}`} pointerEvents="none" style={[styles.halfLine, { top: TOP + h * HOUR + HOUR / 2, left: GUTTER, borderColor: c.separator }]} />
          ))}
          <View style={[styles.columns, { top: TOP }]}>
            <View style={{ width: GUTTER }} />
            {days.map((d) => {
              const timed = dayOf(d).timed;
              const placed = layoutTimed(timed, SPAN);
              const isToday = sameDay(d, today);
              return (
                <View key={d.toISOString()} style={[styles.column, { borderColor: c.separator }, isToday && !single && { backgroundColor: c.hover }]}>
                  {/* Cada meia hora é um alvo: o rato mostra-a, um clique cria lá. */}
                  {Array.from({ length: 48 }, (_, s) => (
                    <Pressable key={s} onPress={(e) => tapSlot(d, s * 30, e)} style={styles.slot} accessible={false}>
                      {(state) =>
                        (state as { hovered?: boolean }).hovered && !drag ? (
                          <View style={[styles.slotHint, { borderColor: c.border }]}>
                            <Text variant="meta" color="textTertiary" style={[styles.slotText, tabular]}>{`+ ${clock(s * 30)}`}</Text>
                          </View>
                        ) : null
                      }
                    </Pressable>
                  ))}
                  {timed.map((e) => (
                    <TimedBlock key={e.key} entry={e} slot={placed.get(e.key)!} wide={single} />
                  ))}
                  {preview && sameDay(preview.day, d) && <Preview minutes={preview.minutes!} title={drag!.entry.title} />}
                  {isToday && (
                    <View pointerEvents="none" style={[styles.now, { top: nowTop - TOP }]}>
                      <View style={[styles.nowDot, { backgroundColor: c.accent }]} />
                      <View style={[styles.nowLine, { backgroundColor: c.accent }]} />
                    </View>
                  )}
                </View>
              );
            })}
          </View>
          {/* A hora certa na margem, numa pílula. */}
          {hasToday && (
            <View pointerEvents="none" style={[styles.nowLabel, { top: nowTop - 9 }]}>
              <View style={[styles.nowPill, { backgroundColor: c.accent }]}>
                <Text variant="meta" color="onAccent" style={[styles.gutterText, tabular, { fontWeight: '600' }]}>{clock(nowMinutes)}</Text>
              </View>
            </View>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

/** Uma tarefa com hora, no sítio dela. As que se tocam dividem a largura. */
function TimedBlock({ entry, slot, wide }: { entry: Entry; slot: { col: number; cols: number }; wide: boolean }) {
  const c = useColors();
  const { ref, pan, press, dragging, open } = useEntryGesture(entry);
  const top = (entry.minutes! / 60) * HOUR + 1;
  const height = (SPAN / 60) * HOUR - 3;
  const fg = open ? 'onAccent' : entry.overdue ? 'danger' : entry.done ? 'textTertiary' : 'text';
  const folder = entry.task?.folder_id;
  return (
    <GestureDetector gesture={pan}>
      <Pressable
        ref={ref}
        onPress={press}
        accessibilityRole="button"
        accessibilityLabel={`${entry.title || 'Nova tarefa'}, ${clock(entry.minutes!)}${entry.done ? ', feita' : ''}`}
        style={(state) => {
          const hovered = (state as { hovered?: boolean }).hovered;
          return [
            styles.block,
            smooth,
            {
              top,
              height,
              left: `${(slot.col / slot.cols) * 100}%`,
              width: `${100 / slot.cols}%`,
              backgroundColor: open ? c.accent : c.raised,
              borderColor: open ? c.accent : c.border,
              borderLeftColor: open ? c.accent : entry.done ? c.textQuaternary : c.text,
              opacity: dragging ? 0.3 : entry.done && !open ? 0.6 : 1,
            },
            (hovered || open) && elevation(1, c),
          ];
        }}>
        <Ring entry={entry} light={open} />
        <Text variant="meta" color={fg} numberOfLines={1} style={[styles.blockTitle, entry.done && styles.done]}>
          {entry.title || 'Nova tarefa'}
          {wide && folder ? <Text variant="meta" color={open ? 'onAccent' : 'textTertiary'} style={styles.blockFolder}><FolderName id={folder} /></Text> : null}
        </Text>
        {entry.due && <Icon name="flag-outline" size={10} color={entry.overdue && !open ? 'danger' : open ? 'onAccent' : 'textTertiary'} />}
        {slot.cols < 3 && <Text variant="meta" color={open ? 'onAccent' : 'textTertiary'} style={[styles.blockTime, tabular]}>{clock(entry.minutes!)}</Text>}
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
function Preview({ minutes, title }: { minutes: number; title: string }) {
  const c = useColors();
  return (
    <View
      pointerEvents="none"
      style={[
        styles.block,
        { top: (minutes / 60) * HOUR + 1, height: (SPAN / 60) * HOUR - 3, left: 0, width: '100%', backgroundColor: c.raised, borderColor: c.border, borderLeftColor: c.text, zIndex: 5, ...elevation(2, c) },
      ]}>
      <Text variant="meta" numberOfLines={1} style={[styles.blockTitle, { flex: 1 }]}>{title || 'Nova tarefa'}</Text>
      <Text variant="meta" color="textSecondary" style={[styles.blockTime, tabular]}>{clock(minutes)}</Text>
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
  head: { flexDirection: 'row', paddingBottom: 8 },
  dayHead: { flex: 1, alignItems: 'center', gap: 4 },
  dayHeadSingle: { alignItems: 'center', flexDirection: 'row-reverse', justifyContent: 'flex-end', gap: 10, paddingLeft: 4 },
  dayName: { fontSize: 11 },
  dayNum: { minWidth: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  dayNumText: { fontSize: 19, lineHeight: 24 },
  allDay: { flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, zIndex: 2 },
  allDayLabel: { paddingTop: 7, alignItems: 'flex-end', gap: 2 },
  allDayCell: { flex: 1, minWidth: 0, borderLeftWidth: StyleSheet.hairlineWidth, padding: 4, gap: 2 },
  gutter: { width: GUTTER, paddingRight: 10, alignItems: 'flex-end' },
  gutterText: { fontSize: 11, lineHeight: 14 },
  hourText: { marginTop: -7 },
  scroll: { flex: 1 },
  hourLine: { position: 'absolute', left: 0, right: 0, flexDirection: 'row' },
  halfLine: { position: 'absolute', right: 0, borderTopWidth: StyleSheet.hairlineWidth, borderStyle: 'dashed', opacity: 0.6 },
  hairline: { flex: 1, height: StyleSheet.hairlineWidth },
  columns: { position: 'absolute', left: 0, right: 0, bottom: TOP, flexDirection: 'row' },
  column: { flex: 1, minWidth: 0, borderLeftWidth: StyleSheet.hairlineWidth },
  slot: { height: HOUR / 2, padding: 1 },
  slotHint: { flex: 1, borderWidth: 1, borderStyle: 'dashed', borderRadius: radius.sm - 1, justifyContent: 'center', paddingHorizontal: 6 },
  slotText: { fontSize: 11, lineHeight: 13 },
  block: { position: 'absolute', flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: radius.sm, borderWidth: StyleSheet.hairlineWidth, borderLeftWidth: 3, paddingLeft: 7, paddingRight: 7, overflow: 'hidden', marginLeft: 2, marginRight: 2 },
  blockTitle: { fontSize: 12.5, lineHeight: 15, fontWeight: '600', flexShrink: 1 },
  blockFolder: { fontSize: 12, fontWeight: '400' },
  blockTime: { fontSize: 11, lineHeight: 13, marginLeft: 'auto', flexShrink: 0 },
  done: { textDecorationLine: 'line-through' },
  now: { position: 'absolute', left: -4, right: 0, height: 8, marginTop: -4, flexDirection: 'row', alignItems: 'center', zIndex: 6 },
  nowDot: { width: 8, height: 8, borderRadius: 4 },
  nowLine: { flex: 1, height: 1.5 },
  nowLabel: { position: 'absolute', left: 0, width: GUTTER, alignItems: 'flex-end', paddingRight: 6, zIndex: 7 },
  nowPill: { paddingHorizontal: 5, height: 18, borderRadius: 9, justifyContent: 'center' },
  more: { height: CHIP_HEIGHT, justifyContent: 'center', paddingHorizontal: 6, borderRadius: radius.sm - 1, alignSelf: 'flex-start' },
  moreText: { fontSize: 12, lineHeight: 15, fontWeight: '500' },
});
