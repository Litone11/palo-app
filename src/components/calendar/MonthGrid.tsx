import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, View, type GestureResponderEvent, type ViewInstance } from 'react-native';

import { monthGrid, sameDay, startOfDay } from '@/lib/dates';
import { radius, tabular } from '@/theme/tokens';
import { useColors } from '@/theme/theme';
import { Icon, Text } from '@/ui';

import { CHIP_HEIGHT, EventChip } from './Chip';
import { measure, rectNow, useCalendar, type Rect } from './context';
import { dayKey, useCalendarDays } from './model';

const weekdayNames = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
const smooth = Platform.OS === 'web' ? ({ transitionProperty: 'background-color', transitionDuration: '120ms' } as object) : null;
const monthShort = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const HEAD = 28;
const GAP = 2;
/** Dois cliques seguidos no mesmo dia, até este intervalo, criam uma tarefa. */
const DOUBLE_MS = 350;

/**
 * O mês inteiro numa grelha que enche o ecrã, como no Calendário da Apple:
 * o número no canto, o dia de hoje num círculo, e em cada dia as tarefas
 * que lá cabem. As que não cabem ficam em "+3", que as mostra todas.
 *
 * Um clique escolhe o dia; dois criam uma tarefa nesse dia. As tarefas
 * arrastam-se de um dia para outro.
 */
export function MonthGrid({ year, month }: { year: number; month: number }) {
  const c = useColors();
  const { selected, select, create, openDay, drag, registerGrid } = useCalendar();
  const dayOf = useCalendarDays();
  const days = monthGrid(year, month);
  const rows = days.length / 7;
  const today = startOfDay(new Date());
  const body = useRef<ViewInstance>(null);
  const rect = useRef<Rect | null>(null);
  const [height, setHeight] = useState(0);
  const lastTap = useRef<{ key: string; at: number } | null>(null);

  useEffect(() => {
    const grid = monthGrid(year, month);
    const count = grid.length / 7;
    registerGrid({
      // Na web mede-se já, para o primeiro movimento de um arrasto ter alvo.
      prepare: () => {
        const now = rectNow(body.current);
        if (now) rect.current = now;
        else return measure(body.current).then((r) => void (rect.current = r));
      },
      hit: (x, y) => {
        const r = rect.current;
        if (!r) return null;
        const col = Math.floor(((x - r.x) / r.width) * 7);
        const row = Math.floor(((y - r.y) / r.height) * count);
        if (col < 0 || col > 6 || row < 0 || row >= count) return null;
        return { day: grid[row * 7 + col], minutes: null, keepTime: true };
      },
    });
    return () => registerGrid(null);
  }, [year, month, registerGrid]);

  const tap = (d: Date, e: GestureResponderEvent) => {
    const key = dayKey(d);
    const now = e.timeStamp;
    const double = lastTap.current?.key === key && now - lastTap.current.at < DOUBLE_MS;
    lastTap.current = double ? null : { key, at: now };
    select(d);
    if (double) measure(e.currentTarget).then((r) => create(d, null, r));
  };

  // Quantas entradas cabem numa célula, com a linha do número em cima.
  const rowHeight = height / rows;
  const fits = Math.max(1, Math.floor((rowHeight - HEAD - 4) / (CHIP_HEIGHT + GAP)));

  return (
    <View style={styles.root}>
      <View style={styles.head}>
        {weekdayNames.map((w, i) => (
          <View key={w} style={styles.headCell}>
            <Text variant="label" color={i >= 5 ? 'textQuaternary' : 'textTertiary'} style={styles.weekday}>{w}</Text>
          </View>
        ))}
      </View>
      <View ref={body} onLayout={(e) => setHeight(e.nativeEvent.layout.height)} style={[styles.body, { borderColor: c.separator }]}>
        {Array.from({ length: rows }, (_, r) => (
          <View key={r} style={styles.row}>
            {days.slice(r * 7, r * 7 + 7).map((d, i) => {
              const { allDay, timed } = dayOf(d);
              const entries = [...allDay, ...timed];
              const outside = d.getMonth() !== month;
              const isToday = sameDay(d, today);
              const isSelected = sameDay(d, selected);
              const target = drag?.target && sameDay(drag.target.day, d);
              const overflow = entries.length > fits;
              const visible = overflow ? entries.slice(0, fits - 1) : entries;
              return (
                <Pressable
                  key={d.toISOString()}
                  onPress={(e) => tap(d, e)}
                  // Uma célula da grelha, não um botão: tem botões lá dentro.
                  role="cell"
                  aria-selected={isSelected}
                  accessibilityLabel={`${d.getDate()} de ${monthShort[d.getMonth()]}${entries.length ? `, ${entries.length} ${entries.length === 1 ? 'coisa' : 'coisas'}` : ''}`}
                  style={(state) => [
                    styles.cell,
                    smooth,
                    { borderColor: c.separator, borderLeftWidth: i === 0 ? 0 : StyleSheet.hairlineWidth },
                    // Os fins de semana num tom abaixo, como no Calendário.
                    i >= 5 && { backgroundColor: c.sidebar },
                    isToday && { backgroundColor: c.hover },
                    (state as { hovered?: boolean }).hovered && !drag && { backgroundColor: c.hover },
                    target && { backgroundColor: c.selected },
                  ]}>
                  {(state) => (
                    <>
                      <View style={styles.cellHead}>
                        {(state as { hovered?: boolean }).hovered && !drag && (
                          <Pressable
                            onPress={(ev) => measure(ev.currentTarget).then((rect) => create(d, null, rect))}
                            accessibilityRole="button"
                            accessibilityLabel={`Nova tarefa a ${d.getDate()} de ${monthShort[d.getMonth()]}`}
                            hitSlop={4}
                            style={(st) => [styles.add, { backgroundColor: (st as { hovered?: boolean }).hovered ? c.pressed : 'transparent' }]}>
                            <Icon name="add" size={14} color="textSecondary" />
                          </Pressable>
                        )}
                        <View style={{ flex: 1 }} />
                        {d.getDate() === 1 && (
                          <Text variant="meta" color={outside ? 'textQuaternary' : 'textSecondary'} style={styles.monthLabel}>{monthShort[d.getMonth()]}</Text>
                        )}
                        <View style={[styles.num, isToday ? { backgroundColor: c.accent } : isSelected && { backgroundColor: c.well }]}>
                          <Text
                            variant="meta"
                            color={isToday ? 'onAccent' : outside ? 'textQuaternary' : 'text'}
                            maxFontSizeMultiplier={1.2}
                            style={[tabular, styles.numText, (isToday || isSelected) && { fontWeight: '600' }]}>
                            {d.getDate()}
                          </Text>
                        </View>
                      </View>
                      <View style={[styles.entries, outside && { opacity: 0.55 }]}>
                        {visible.map((e) => <EventChip key={e.key} entry={e} />)}
                        {overflow && (
                          <Pressable
                            onPress={(ev) => measure(ev.currentTarget).then((rect) => openDay(d, rect))}
                            accessibilityRole="button"
                            accessibilityLabel={`Mais ${entries.length - visible.length}`}
                            style={(state) => [styles.more, (state as { hovered?: boolean }).hovered && { backgroundColor: c.hover }]}>
                            <Text variant="meta" color="textSecondary" style={styles.moreText}>{`+${entries.length - visible.length}`}</Text>
                          </Pressable>
                        )}
                      </View>
                    </>
                  )}
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  head: { flexDirection: 'row', paddingBottom: 6 },
  headCell: { flex: 1, alignItems: 'flex-end', paddingRight: 10 },
  weekday: { fontSize: 10.5 },
  add: { width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  body: { flex: 1, borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth },
  row: { flex: 1, flexDirection: 'row' },
  cell: { flex: 1, minWidth: 0, borderTopWidth: StyleSheet.hairlineWidth, paddingHorizontal: 3, paddingBottom: 3, overflow: 'hidden' },
  cellHead: { height: HEAD, flexDirection: 'row', alignItems: 'center', gap: 4, paddingRight: 2 },
  monthLabel: { fontSize: 12, fontWeight: '500' },
  num: { minWidth: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 },
  numText: { fontSize: 12.5, lineHeight: 16 },
  entries: { gap: GAP },
  more: { height: CHIP_HEIGHT, justifyContent: 'center', paddingHorizontal: 6, borderRadius: radius.sm - 1, alignSelf: 'flex-start' },
  moreText: { fontSize: 12, lineHeight: 15, fontWeight: '500' },
});
