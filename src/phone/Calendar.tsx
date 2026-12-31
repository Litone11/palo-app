import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { monthGrid, monthLong } from '@/lib/dates';
import type { Task } from '@/lib/types';

import { dayDate, dayKey, longDay, today } from './draft';
import { IconPress, Press, Words } from './kit';
import { C } from './look';
import { move, sameMonth, sameWeek, weekName } from './year';

const LOW = 48;
const TALL = 138;
const GAP = 2;
const EASE = { duration: 280, easing: Easing.bezier(0.2, 0.8, 0.2, 1) };
const names = ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'];
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

export const countOf = (n: number) => (n === 0 ? 'Nada marcado' : n === 1 ? '1 tarefa' : `${n} tarefas`);

/**
 * Um só calendário: recolhido mostra a semana do dia escolhido, alta e com uma
 * barra por tarefa; puxado para baixo mostra o mês. `p` vai de 0 a 1 e, a meio
 * do gesto, segue o dedo.
 */
export function Calendar({ day, onDay, tasksOn, colorOf }: { day: string; onDay: (key: string) => void; tasksOn: (key: string) => Task[]; colorOf: (t: Task) => string }) {
  const [open, setOpen] = useState(false);
  const p = useSharedValue(0);
  const from = useSharedValue(0);
  const dropped = useRef(0);

  const chosen = dayDate(day);
  const now = today();
  const cells = monthGrid(chosen.getFullYear(), chosen.getMonth());
  const rows = cells.length / 7;
  const row = Math.floor(cells.findIndex((d) => dayKey(d) === day) / 7);
  const full = rows * (LOW + GAP) - GAP;
  const here = dayDate(now);
  const unit = open ? 'month' : 'week';
  const away = !(open ? sameMonth(chosen, here) : sameWeek(chosen, here));
  const step = (by: number) => onDay(dayKey(move(chosen, by, unit, here)));

  const settle = (to: boolean) => {
    dropped.current = Date.now();
    setOpen(to);
  };
  const flip = () => {
    if (Date.now() - dropped.current < 80) return;
    p.set(withTiming(open ? 0 : 1, EASE));
    setOpen(!open);
  };
  const pan = usePanGesture({
    activeOffsetY: [-8, 8],
    failOffsetX: [-18, 18],
    onActivate: () => {
      'worklet';
      from.set(p.get());
    },
    onUpdate: (e) => {
      'worklet';
      p.set(Math.min(1, Math.max(0, from.get() + e.translationY / (full - TALL))));
    },
    onDeactivate: (e) => {
      'worklet';
      // Um gesto rápido manda; senão, basta um terço do caminho.
      const to = Math.abs(e.velocityY) > 300 ? e.velocityY > 0 : p.get() > (from.get() < 0.5 ? 0.33 : 0.67);
      p.set(withTiming(to ? 1 : 0, EASE));
      scheduleOnRN(settle, to);
    },
  });

  const box = useAnimatedStyle(() => ({ height: TALL + (full - TALL) * p.get() }));
  const grid = useAnimatedStyle(() => ({ transform: [{ translateY: -(1 - p.get()) * row * (LOW + GAP) }] }));
  const mine = useAnimatedStyle(() => ({ height: TALL + (LOW - TALL) * p.get() }));
  const others = useAnimatedStyle(() => ({ opacity: Math.min(1, p.get() * 5) }));
  const dots = useAnimatedStyle(() => ({ opacity: Math.max(0, p.get() * 2 - 1) }));
  const marks = useAnimatedStyle(() => ({ opacity: Math.max(0, 1 - p.get() * 2) }));
  const back = useAnimatedStyle(() => ({ opacity: 1 - p.get() }));
  const dim = useAnimatedStyle(() => ({ opacity: 1 - p.get() * 0.5 }));

  const cell = (d: Date, inRow: boolean) => {
    const key = dayKey(d);
    const tasks = tasksOn(key);
    const on = key === day;
    const left = tasks.filter((t) => !t.is_completed);
    return (
      <Press
        key={key}
        onPress={() => {
          // O fim de um arrasto não conta como toque.
          if (Date.now() - dropped.current > 80) onDay(key);
        }}
        accessibilityLabel={`${longDay(key)}, ${countOf(tasks.length).toLowerCase()}`}
        accessibilityState={{ selected: on }}
        style={styles.cell}>
        {on && <Animated.View style={[StyleSheet.absoluteFill, styles.chosen, back]} />}
        <Animated.View style={[{ alignItems: 'center' }, d.getMonth() !== chosen.getMonth() && dim]}>
          <View style={[styles.number, on && { backgroundColor: C.ink }]}>
            <Words weight="display" size={18} line={32} color={on ? C.onInk : key === now ? C.acc : key < now ? C.sec : C.ink} maxFontSizeMultiplier={1.1}>{d.getDate()}</Words>
          </View>
        </Animated.View>
        {left.length > 0 && (
          <Animated.View style={[styles.dots, dots]}>
            {left.slice(0, 3).map((t) => <View key={t.id} style={[styles.dot, { backgroundColor: colorOf(t) }]} />)}
          </Animated.View>
        )}
        {inRow && (
          <Animated.View style={[styles.marks, marks]}>
            {tasks.slice(0, 7).map((t) => <View key={t.id} style={[styles.mark, t.is_completed ? { borderColor: C.dashed } : { borderColor: colorOf(t), backgroundColor: colorOf(t) }]} />)}
          </Animated.View>
        )}
      </Press>
    );
  };

  return (
    <View>
      <View style={styles.period}>
        <Words accessibilityRole="header" accessibilityLiveRegion="polite" weight="display" size={20} line={26} numberOfLines={1} style={{ flex: 1, letterSpacing: -0.3 }}>
          {open ? `${cap(monthLong[chosen.getMonth()])} ${chosen.getFullYear()}` : weekName(chosen)}
        </Words>
        {away && (
          <Press onPress={() => onDay(now)} style={styles.now}>
            <Words size={14} weight="medium" color={C.acc}>Hoje</Words>
          </Press>
        )}
        <IconPress name="back" label={open ? 'Mês anterior' : 'Semana anterior'} onPress={() => step(-1)} />
        <IconPress name="next" label={open ? 'Mês seguinte' : 'Semana seguinte'} onPress={() => step(1)} />
      </View>
      <GestureDetector gesture={pan}>
        <View style={{ paddingHorizontal: 16 }}>
          <View style={styles.row} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            {names.map((n) => <Words key={n} size={12} line={20} color={C.sec} style={{ flex: 1, textAlign: 'center' }}>{n}</Words>)}
          </View>
          <Animated.View style={[{ overflow: 'hidden' }, box]}>
            <Animated.View style={grid}>
              {Array.from({ length: rows }, (_, i) => (
                <Animated.View
                  key={i}
                  // Recolhido, as outras semanas não existem para o leitor de ecrã.
                  accessibilityElementsHidden={i !== row && !open}
                  importantForAccessibility={i !== row && !open ? 'no-hide-descendants' : 'auto'}
                  style={[styles.row, { height: LOW, marginBottom: GAP }, i === row ? mine : others]}>
                  {cells.slice(i * 7, i * 7 + 7).map((d) => cell(d, i === row))}
                </Animated.View>
              ))}
            </Animated.View>
          </Animated.View>
          <Press onPress={flip} accessibilityLabel={open ? 'Mostrar só a semana' : 'Mostrar o mês todo'} accessibilityState={{ expanded: open }} style={styles.handle}>
            <View style={styles.bar} />
          </Press>
        </View>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  period: { height: 48, paddingLeft: 24, paddingRight: 16, flexDirection: 'row', alignItems: 'center' },
  now: { height: 44, paddingHorizontal: 12, justifyContent: 'center' },
  row: { flexDirection: 'row', columnGap: 4 },
  cell: { flex: 1, minWidth: 0, paddingTop: 2, borderRadius: 18, overflow: 'hidden' },
  chosen: { borderRadius: 18, backgroundColor: C.card },
  number: { width: 34, borderRadius: 12, alignItems: 'center' },
  dots: { position: 'absolute', top: 38, left: 0, right: 0, flexDirection: 'row', justifyContent: 'center', gap: 3 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  marks: { position: 'absolute', top: 42, left: 5, right: 5, gap: 3 },
  mark: { height: 10, borderRadius: 4, borderWidth: 1.5 },
  handle: { height: 44, marginVertical: -6, alignItems: 'center', justifyContent: 'center' },
  bar: { width: 40, height: 5, borderRadius: 3, backgroundColor: '#6B6E75' },
});
