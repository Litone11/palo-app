import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View, type GestureResponderEvent, type ScrollViewInstance } from 'react-native';

import { addDays, isWeekend, sameDay, startOfDay } from '@/lib/dates';
import { webData } from '@/lib/web';
import { radius, tabular } from '@/theme/tokens';
import { useColors } from '@/theme/theme';
import { Icon, Text } from '@/ui';

import { CHIP_HEIGHT, EventChip } from './Chip';
import { measure, rectNow, useCalendar, type Rect } from './context';
import { clicks, dayKey, daysBetween, useCalendarDays, weekOf } from './model';

const weekdayNames = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
const smooth = Platform.OS === 'web' ? ({ transitionProperty: 'background-color', transitionDuration: '120ms' } as object) : null;
const monthShort = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
/** A linha do número, em cima de cada dia. */
const HEAD = 20;
const GAP = 4;
const PAD = 6;
/** Dois cliques seguidos no mesmo dia, até este intervalo, criam uma tarefa. */
const DOUBLE_MS = 500;

/** Quantas semanas há de cada lado do que se vê; perto da ponta, a janela anda. */
const WINDOW_WEEKS = 52;
/** Semanas à vista de cada vez: um mês inteiro cabe sempre. */
const ROWS = 6;

/**
 * Os meses em semanas que correm na vertical, sem fim, como no Calendário da
 * Apple: o número no canto, o dia de hoje num círculo, e em cada dia as
 * tarefas que lá cabem (as outras ficam em "+3"). O mês do meio do ecrã é o
 * que conta: os dias dos outros ficam mais apagados, e o título acompanha.
 *
 * Um clique escolhe o dia; dois criam uma tarefa nesse dia. As tarefas
 * arrastam-se de um dia para outro.
 */
export function MonthGrid({ anchor, onVisible }: { anchor: Date; onVisible: (month: Date) => void }) {
  const c = useColors();
  const { selected, select, create, openDay, drag, registerGrid, hidden } = useCalendar();
  const dayOf = useCalendarDays(hidden);
  const today = startOfDay(new Date());
  const scroller = useRef<ScrollViewInstance>(null);
  const rect = useRef<Rect | null>(null);
  const scrollY = useRef(0);
  const settle = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [height, setHeight] = useState(0);
  const span = WINDOW_WEEKS * 2 + ROWS;
  const [base, setBase] = useState(() => addDays(weekOf(anchor)[0], -WINDOW_WEEKS * 7));
  const weeks = Array.from({ length: span }, (_, i) => addDays(base, i * 7));
  const rowHeight = height / ROWS;
  const month = anchor.getMonth();
  // O mês à vista, tal como foi dito ao calendário.
  const shown = useRef(monthKey(anchor));
  const geometry = useRef({ base, rowHeight });
  useLayoutEffect(() => {
    geometry.current = { base, rowHeight };
  });

  // A semana onde começa um mês: é ela que fica no topo.
  const rowOf = (b: Date, m: Date) => Math.floor(daysBetween(b, weekOf(new Date(m.getFullYear(), m.getMonth(), 1))[0]) / 7);

  // Ao montar, ao mudar a altura ou ao a janela andar: o mês certo no topo, sem animação.
  useLayoutEffect(() => {
    if (!rowHeight) return;
    const [y, m] = shown.current.split('-').map(Number);
    const top = rowOf(base, new Date(y, m, 1)) * rowHeight;
    scrollY.current = top;
    scroller.current?.scrollTo({ y: top, animated: false });
  }, [base, rowHeight]);

  // Setas, Hoje ou o mês pequeno: desliza até lá (ou a janela vem ter com o mês).
  const anchorKey = monthKey(anchor);
  useEffect(() => {
    if (anchorKey === shown.current) return;
    shown.current = anchorKey;
    const [y, m] = anchorKey.split('-').map(Number);
    const target = new Date(y, m, 1);
    const { base: b, rowHeight: h } = geometry.current;
    const row = rowOf(b, target);
    if (row < ROWS || row > span - ROWS * 2) setBase(addDays(weekOf(target)[0], -WINDOW_WEEKS * 7));
    else scroller.current?.scrollTo({ y: row * h, animated: true });
  }, [anchorKey, span]);

  const onScroll = (y: number) => {
    scrollY.current = y;
    if (!rowHeight) return;
    // O mês que conta é o da quinta-feira da semana a meio do ecrã.
    const middle = Math.max(0, Math.min(span - 1, Math.floor((y + height / 2) / rowHeight)));
    const thursday = addDays(weeks[middle], 3);
    const key = monthKey(thursday);
    if (key !== shown.current) {
      shown.current = key;
      onVisible(new Date(thursday.getFullYear(), thursday.getMonth(), 1));
    }
    // Parado perto da ponta, a janela anda para o mês ficar ao meio.
    const top = Math.floor(y / rowHeight);
    clearTimeout(settle.current);
    settle.current = setTimeout(() => {
      if (top < ROWS * 2 || top > span - ROWS * 3) setBase(addDays(weekOf(thursday)[0], -WINDOW_WEEKS * 7));
    }, 250);
  };
  useEffect(() => () => clearTimeout(settle.current), []);

  useEffect(() => {
    registerGrid({
      // Na web mede-se já, para o primeiro movimento de um arrasto ter alvo.
      prepare: () => {
        const now = rectNow(scroller.current);
        if (now) rect.current = now;
        else return measure(scroller.current).then((r) => void (rect.current = r));
      },
      hit: (x, y) => {
        const r = rect.current;
        const { base: b, rowHeight: h } = geometry.current;
        if (!r || !h || y < r.y || y > r.y + r.height) return null;
        const col = Math.floor(((x - r.x) / r.width) * 7);
        const row = Math.floor((y - r.y + scrollY.current) / h);
        if (col < 0 || col > 6 || row < 0 || row >= span) return null;
        return { day: addDays(b, row * 7 + col), minutes: null, keepTime: true };
      },
    });
    return () => registerGrid(null);
  }, [registerGrid, span]);

  // Dois cliques no mesmo dia, seguidos: guardado fora do React, como um relógio.
  const [isDouble] = useState(() => {
    let last: { key: string; at: number } | null = null;
    return (key: string, at: number) => {
      const double = last?.key === key && at - last.at < DOUBLE_MS;
      last = double ? null : { key, at };
      return double;
    };
  });
  const tap = (d: Date, e: GestureResponderEvent) => {
    select(d);
    if (clicks(e) === 2 || (clicks(e) === 0 && isDouble(dayKey(d), e.timeStamp))) measure(e.currentTarget).then((r) => create(d, null, r));
  };

  // Quantas entradas cabem numa célula, com a linha do número em cima. As
  // que sobram contam-se ao lado do número.
  const fits = Math.max(1, Math.floor((rowHeight - PAD * 2 - HEAD + GAP) / (CHIP_HEIGHT + GAP)));

  return (
    <View style={styles.root}>
      <View style={[styles.head, { borderBottomColor: c.border }]}>
        {weekdayNames.map((w, i) => (
          <View key={w} style={[styles.headCell, i > 0 && { borderLeftWidth: 1, borderLeftColor: c.border }, i >= 5 && { backgroundColor: c.weekend }]}>
            <Text variant="label" color="textQuaternary" style={styles.weekday}>{w}</Text>
          </View>
        ))}
      </View>
      <ScrollView
        ref={scroller}
        onLayout={(e) => setHeight(e.nativeEvent.layout.height)}
        onScroll={(e) => onScroll(e.nativeEvent.contentOffset.y)}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        style={styles.body}>
        {rowHeight > 0 &&
          weeks.map((start) => (
            <View key={start.toISOString()} style={[styles.row, { height: rowHeight }]}>
              {Array.from({ length: 7 }, (_, i) => {
                const d = addDays(start, i);
                const { allDay, timed } = dayOf(d);
                const entries = [...allDay, ...timed];
                const outside = d.getMonth() !== month;
                const isToday = sameDay(d, today);
                const isSelected = sameDay(d, selected);
                const target = drag?.target && sameDay(drag.target.day, d);
                const visible = entries.slice(0, fits);
                const hidden = entries.length - visible.length;
                return (
                  <Pressable
                    key={i}
                    onPress={(e) => tap(d, e)}
                    {...webData({ day: dayKey(d) })}
                    // Uma célula da grelha, não um botão: tem botões lá dentro.
                    role="cell"
                    aria-selected={isSelected}
                    accessibilityLabel={`${d.getDate()} de ${monthShort[d.getMonth()]}${entries.length ? `, ${entries.length} ${entries.length === 1 ? 'coisa' : 'coisas'}` : ''}`}
                    style={(state) => [
                      styles.cell,
                      smooth,
                      { borderColor: c.gridLine },
                      // O fim de semana num tom ao lado, os dias de outro mês um tom
                      // abaixo, hoje num azul quase nada.
                      isWeekend(d) && { backgroundColor: c.weekend },
                      outside && { backgroundColor: c.otherMonth },
                      (state as { hovered?: boolean }).hovered && !drag && { backgroundColor: c.hover },
                      target && { backgroundColor: c.selected },
                    ]}>
                    {(state) => (
                      <>
                        {/* Hoje por cima do tom do fim de semana, para um sábado continuar a parecer sábado. */}
                        {isToday && <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: c.todayHead }]} />}
                        {/* O número no canto, a azul se for hoje; à direita, o que não coube e o +. */}
                        <View style={styles.cellHead}>
                          <Text
                            variant="meta"
                            color={isToday ? 'accentText' : isSelected ? 'text' : outside ? 'textQuaternary' : 'textSecondary'}
                            maxFontSizeMultiplier={1.2}
                            style={[tabular, styles.numText, (isToday || isSelected) && { fontWeight: '600' }]}>
                            {d.getDate()}
                            {d.getDate() === 1 ? ` ${monthShort[d.getMonth()]}` : ''}
                          </Text>
                          <View style={{ flex: 1 }} />
                          {(state as { hovered?: boolean }).hovered && !drag && (
                            <Pressable
                              onPress={(ev) => measure(ev.currentTarget).then((r) => create(d, null, r))}
                              accessibilityRole="button"
                              accessibilityLabel={`Nova tarefa a ${d.getDate()} de ${monthShort[d.getMonth()]}`}
                              hitSlop={4}
                              style={(st) => [styles.add, { backgroundColor: (st as { hovered?: boolean }).hovered ? c.pressed : 'transparent' }]}>
                              <Icon name="add" size={13} color="textSecondary" />
                            </Pressable>
                          )}
                          {hidden > 0 && (
                            <Pressable
                              onPress={(ev) => measure(ev.currentTarget).then((r) => openDay(d, r))}
                              accessibilityRole="button"
                              accessibilityLabel={`Mais ${hidden}`}
                              hitSlop={4}
                              style={(st) => [styles.more, (st as { hovered?: boolean }).hovered && { backgroundColor: c.hover }]}>
                              <Text variant="small" color="textSecondary" style={[styles.moreText, tabular]}>{`+${hidden}`}</Text>
                            </Pressable>
                          )}
                        </View>
                        <View style={styles.entries}>
                          {visible.map((e) => <EventChip key={e.key} entry={e} compact />)}
                        </View>
                      </>
                    )}
                  </Pressable>
                );
              })}
            </View>
          ))}
      </ScrollView>
    </View>
  );
}

const monthKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}`;

const styles = StyleSheet.create({
  root: { flex: 1 },
  head: { flexDirection: 'row', borderBottomWidth: 1 },
  headCell: { flex: 1, paddingVertical: 8, paddingHorizontal: 10 },
  // Os nomes dos dias em maiúsculas pequenas, como os cabeçalhos de tabela.
  weekday: { textTransform: 'uppercase', letterSpacing: 0.44 },
  add: { width: 18, height: 18, borderRadius: radius.xs, alignItems: 'center', justifyContent: 'center' },
  body: { flex: 1 },
  row: { flexDirection: 'row' },
  cell: { flex: 1, minWidth: 0, borderRightWidth: 1, borderBottomWidth: 1, padding: PAD, overflow: 'hidden' },
  cellHead: { height: HEAD, flexDirection: 'row', alignItems: 'flex-start', gap: 4, paddingLeft: 1 },
  numText: { fontSize: 11.5, lineHeight: 15 },
  entries: { gap: GAP },
  more: { height: 16, justifyContent: 'center', paddingHorizontal: 5, borderRadius: radius.xs },
  moreText: { fontWeight: '500' },
});
