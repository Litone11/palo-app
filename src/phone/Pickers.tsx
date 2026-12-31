import { createContext, useCallback, useContext, useEffect, useRef, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { monthGrid, monthLong } from '@/lib/dates';
import type { Priority } from '@/lib/types';

import { useCard } from './cardState';
import { dayKey, longDay, today, wheels, type Draft } from './draft';
import { byArea, nameOf } from './folders';
import { IconPress, Press, Words } from './kit';
import { C, toneOf, web, type Tone } from './look';

/** O que se escolhe abre por cima dos botões, sem fechar o teclado. */
export function Picker({ tone, tight }: { tone: Tone; tight: boolean }) {
  const { open } = useCard();
  if (!open?.menu) return null;
  return (
    <Animated.View key={open.menu} entering={FadeIn.duration(160)}>
      {open.menu === 'day' && <Days tone={tone} tight={tight} />}
      {open.menu === 'hour' && <Hours tone={tone} />}
      {open.menu === 'priority' && <Priorities />}
      {open.menu === 'repeat' && <Repeats />}
      {open.menu === 'folder' && <Folders />}
    </Animated.View>
  );
}

const names = ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'];

function Days({ tone, tight }: { tone: Tone; tight: boolean }) {
  const { open, draft, put, setMonth } = useCard();
  const month = open!.month;
  const [y, m] = [month.getFullYear(), month.getMonth()];
  const now = today();
  const cells = monthGrid(y, m);
  const height = tight ? 36 : 44;
  const label = y === new Date().getFullYear() ? monthLong[m] : `${monthLong[m].slice(0, 3)} ${y}`;
  return (
    <View style={styles.days}>
      <View style={styles.month}>
        <Words weight="display" size={18} line={24} accessibilityLiveRegion="polite" style={{ flex: 1 }}>{label[0].toUpperCase() + label.slice(1)}</Words>
        {!!draft.day && <TextPress title="Sem dia" color={tone.soft} onPress={() => put({ day: '' })} />}
        <IconPress name="back" label="Mês anterior" onPress={() => setMonth(new Date(y, m - 1, 1))} />
        <IconPress name="next" label="Mês seguinte" onPress={() => setMonth(new Date(y, m + 1, 1))} />
      </View>
      <View style={styles.week} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        {names.map((n) => <Words key={n} size={12} line={18} color={tone.soft} style={styles.cell}>{n}</Words>)}
      </View>
      {Array.from({ length: cells.length / 7 }, (_, w) => (
        <View key={w} style={styles.week}>
          {cells.slice(w * 7, w * 7 + 7).map((d) => {
            const key = dayKey(d);
            if (d.getMonth() !== m) return <View key={key} style={styles.cell} />;
            const on = key === draft.day;
            return (
              <Press key={key} onPress={() => put({ day: key })} accessibilityLabel={longDay(key)} accessibilityState={{ selected: on }} style={[styles.cell, styles.center, { height }]}>
                <View style={[styles.day, on && { backgroundColor: C.ink }]}>
                  <Words weight="display" size={17} line={22} color={on ? C.onInk : key === now ? C.acc : key < now ? tone.soft : C.ink}>{d.getDate()}</Words>
                </View>
              </Press>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const ITEM = 44;

function Hours({ tone }: { tone: Tone }) {
  const { draft, put, turn } = useCard();
  const w = wheels(draft.hour);
  return (
    <View style={styles.hours}>
      <View style={styles.band} />
      <Wheel label="Horas" values={w.hours} value={w.h} soft={tone.soft} onPick={(v) => turn('h', v)} />
      <Words weight="display" size={24} line={ITEM}>:</Words>
      <Wheel label="Minutos" values={w.minutes} value={w.m} soft={tone.soft} onPick={(v) => turn('m', v)} />
      <View style={styles.never}>
        <TextPress title="Sem hora" color={tone.soft} onPress={() => put({ hour: '' })} />
      </View>
    </View>
  );
}

/** Uma roda: ao parar, o número ao meio é o escolhido. Tocar num número leva-o ao meio. */
function Wheel({ label, values, value, soft, onPick }: { label: string; values: string[]; value: string; soft: string; onPick: (v: string) => void }) {
  const list = useRef<ScrollViewInstance>(null);
  const rest = useRef<ReturnType<typeof setTimeout> | null>(null);
  const placed = useRef(false);
  useEffect(() => () => {
    if (rest.current) clearTimeout(rest.current);
  }, []);
  const go = (i: number, animated = true) => list.current?.scrollTo({ y: i * ITEM, animated });
  const move = (by: number) => {
    const i = (values.indexOf(value) + by + values.length) % values.length;
    go(i);
    onPick(values[i]);
  };
  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ text: value }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => move(e.nativeEvent.actionName === 'increment' ? 1 : -1)}
      style={styles.wheel}>
      <ScrollView
        ref={list}
        onLayout={() => {
          if (placed.current) return;
          placed.current = true;
          go(values.indexOf(value), false);
        }}
        showsVerticalScrollIndicator={false}
        snapToInterval={ITEM}
        decelerationRate="fast"
        keyboardShouldPersistTaps="always"
        scrollEventThrottle={16}
        onScroll={(e) => {
          const y = e.nativeEvent.contentOffset.y;
          if (rest.current) clearTimeout(rest.current);
          rest.current = setTimeout(() => {
            const i = Math.max(0, Math.min(values.length - 1, Math.round(y / ITEM)));
            // No browser a roda não para sozinha num número.
            if (web && Math.abs(y - i * ITEM) > 1) return go(i);
            if (values[i] !== value) onPick(values[i]);
          }, 110);
        }}
        contentContainerStyle={{ paddingVertical: ITEM }}>
        {values.map((v, i) => (
          <Press key={v} onPress={() => { go(i); onPick(v); }} style={styles.number}>
            <Words weight="display" size={24} line={ITEM} color={v === value ? C.ink : soft} style={{ fontVariant: ['tabular-nums'] }}>{v}</Words>
          </Press>
        ))}
      </ScrollView>
    </View>
  );
}

function Priorities() {
  const { draft, put } = useCard();
  return (
    <Options label="Prioridade">
      {([1, 2, 3, 4] as Priority[]).map((p) => <Option key={p} title={p === 4 ? 'Nenhuma' : `P${p}`} on={draft.priority === p} onPress={() => put({ priority: p })} />)}
    </Options>
  );
}

const repeats: { kind: Draft['repeat']; title: string; short: string }[] = [
  { kind: '', title: 'Não repete', short: '' },
  { kind: 'daily', title: 'Todos os dias', short: 'Diária' },
  { kind: 'weekdays', title: 'Dias úteis', short: 'Úteis' },
  { kind: 'weekly', title: 'Todas as semanas', short: 'Semanal' },
  { kind: 'monthly', title: 'Todos os meses', short: 'Mensal' },
];
export const repeatShort = (kind: Draft['repeat']) => repeats.find((r) => r.kind === kind)!.short;

function Repeats() {
  const { draft, put } = useCard();
  return (
    <Options label="Repetir">
      {repeats.map((r) => <Option key={r.kind} title={r.title} on={draft.repeat === r.kind} onPress={() => put({ repeat: r.kind })} />)}
    </Options>
  );
}

function Folders() {
  const { draft, folders, put } = useCard();
  return (
    <Options label="Projeto">
      <Option title={draft.day ? 'Sem projeto' : 'Entrada'} on={!draft.folder} onPress={() => put({ folder: null })} />
      {byArea(folders, draft.folder).map((f) => <Option key={f.id} title={nameOf(f)} bg={toneOf(f).edge} on={draft.folder === f.id} onPress={() => put({ folder: f.id })} />)}
    </Options>
  );
}

/** Diz onde está a opção escolhida, para a fila abrir já com ela à vista. */
const Chosen = createContext<(x: number) => void>(() => {});

function Options({ label, children }: { label: string; children: ReactNode }) {
  const list = useRef<ScrollViewInstance>(null);
  const shown = useRef(false);
  const chosen = useCallback((x: number) => {
    if (!shown.current) list.current?.scrollTo({ x: Math.max(0, x - 60), animated: false });
    shown.current = true;
  }, []);
  return (
    <Chosen.Provider value={chosen}>
      <ScrollView ref={list} horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="always" accessibilityLabel={label} contentContainerStyle={styles.options}>
        {children}
      </ScrollView>
    </Chosen.Provider>
  );
}

function Option({ title, on, bg = C.soft, onPress }: { title: string; on: boolean; bg?: string; onPress: () => void }) {
  const chosen = useContext(Chosen);
  return (
    <Press onPress={onPress} onLayout={on ? (e) => chosen(e.nativeEvent.layout.x) : undefined} accessibilityState={{ selected: on }} style={styles.option}>
      <View style={[styles.pill, { backgroundColor: on ? C.ink : bg }]}>
        <Words size={14} line={20} weight="medium" color={on ? C.onInk : C.ink}>{title}</Words>
      </View>
    </Press>
  );
}

function TextPress({ title, color, onPress }: { title: string; color: string; onPress: () => void }) {
  return (
    <Press onPress={onPress} style={styles.text}>
      <Words size={14} weight="medium" color={color}>{title}</Words>
    </Press>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  days: { paddingHorizontal: 8, paddingBottom: 4 },
  month: { height: 44, paddingLeft: 8, flexDirection: 'row', alignItems: 'center' },
  week: { flexDirection: 'row' },
  cell: { flex: 1, textAlign: 'center' },
  day: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  hours: { flexDirection: 'row', justifyContent: 'center', gap: 4, marginHorizontal: 12, marginTop: 4, marginBottom: 2, alignItems: 'center' },
  band: { position: 'absolute', left: 0, right: 0, top: ITEM, height: ITEM, borderRadius: 12, backgroundColor: C.soft },
  wheel: { width: 72, height: ITEM * 3 },
  number: { height: ITEM, alignItems: 'center' },
  never: { position: 'absolute', right: 0, top: ITEM },
  options: { paddingHorizontal: 12, gap: 6 },
  option: { height: 44, justifyContent: 'center' },
  pill: { height: 36, borderRadius: 12, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center' },
  text: { height: 44, paddingHorizontal: 10, justifyContent: 'center' },
});
