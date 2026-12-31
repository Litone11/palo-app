import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { addDays } from '@/lib/dates';
import { useStore } from '@/lib/store';
import type { Task } from '@/lib/types';

import { Calendar, countOf } from '../Calendar';
import { useCard, usePlace } from '../cardState';
import { dayDate, dayKey, longDay, today, type Draft } from '../draft';
import { Glyph, type GlyphName } from '../Glyphs';
import { Screen, SearchPress } from '../Header';
import { Press, Words } from '../kit';
import { C, toneOf } from '../look';
import { NAV_SPACE } from '../NavBar';
import { byDay, byHour, Dashed, dayOf, doneOn, hourOf, useTaskRows } from '../rows';
import { placeIn, stretches, type Stretch } from '../year';

type Mode = 'list' | 'diary';
const views: { key: Mode; label: string; icon: GlyphName }[] = [
  { key: 'list', label: 'Lista', icon: 'list' },
  { key: 'diary', label: 'Diário', icon: 'diary' },
];

/** O que vem aí: o ano numa lista, ou um calendário com o dia por baixo. */
export default function Upcoming() {
  const { ready } = useStore();
  const [view, setView] = useState<Mode>('list');
  const [day, setDay] = useState(today);
  return (
    <Screen
      title="Em breve"
      actions={
        <>
          <View accessibilityRole="tablist" style={styles.tabs}>
            {views.map((v) => {
              const on = v.key === view;
              return (
                <Press key={v.key} onPress={() => setView(v.key)} accessibilityRole="tab" accessibilityLabel={v.label} accessibilityState={{ selected: on }} style={styles.tab}>
                  <View style={[styles.pill, on && { backgroundColor: C.ink }]}><Glyph name={v.icon} size={19} weight={2} color={on ? C.onInk : C.sec} /></View>
                </Press>
              );
            })}
          </View>
          <SearchPress />
        </>
      }>
      {!ready ? <ActivityIndicator color={C.sec} style={{ marginTop: 48 }} /> : view === 'list' ? <Year /> : <Diary day={day} onDay={setDay} />}
    </Screen>
  );
}

const bare = { bare: true, height: 48 };
const tall = { height: 64 };

function Year() {
  const { tasks } = useStore();
  const { start } = useCard();
  const row = useTaskRows();
  const insets = useSafeAreaInsets();
  const now = today();
  const where = useMemo(() => ({ day: dayKey(addDays(dayDate(now), 1)) }), [now]);
  usePlace(where, useCallback((d: Draft) => d.day > now, [now]));

  const groups = useMemo(() => {
    const ahead = tasks.filter((t) => !t.deleted_at && dayOf(t) > now && (!t.is_completed || doneOn(t, dayDate(now)))).sort(byDay);
    const inside = (from: string, to: string) => ahead.filter((t) => dayOf(t) >= from && dayOf(t) <= to);
    return stretches(now, (from, to) => ahead.some((t) => dayOf(t) >= from && dayOf(t) <= to)).map((s) => ({ s, items: inside(s.from, s.to) }));
  }, [tasks, now]);

  const render = ({ item: { s, items } }: { item: { s: Stretch; items: Task[] } }) => {
    const day = s.kind === 'day';
    const add = () => start({ day: s.from });
    const label = `Nova tarefa em ${day ? longDay(s.from) : `${s.big} ${s.small}`.trim()}`;
    return (
      <View style={styles.group}>
        <Press onPress={add} accessibilityLabel={label} style={[styles.when, { paddingTop: day ? 10 : 12 }]}>
          <Words weight="display" size={s.size} line={day ? 30 : 24} numberOfLines={1} maxFontSizeMultiplier={1.1} style={{ letterSpacing: -0.4 }}>{s.big}</Words>
          {!!s.small && <Words size={13} line={17} color={C.sec} numberOfLines={1} maxFontSizeMultiplier={1.1}>{s.small}</Words>}
        </Press>
        <View style={styles.items}>
          {items.map((t) => row(t, day ? hourOf(t) : placeIn(s, dayOf(t)), day ? tall : bare))}
          {!items.length && (day ? (
            <Dashed title="Livre" label={label} onPress={add} />
          ) : (
            <Press onPress={add} accessibilityLabel={label} style={styles.none}><Words size={14} line={20} color={C.sec}>Nada marcado</Words></Press>
          ))}
        </View>
      </View>
    );
  };

  return (
    <FlatList
      data={groups}
      keyExtractor={(g) => g.s.key}
      renderItem={render}
      initialNumToRender={12}
      showsVerticalScrollIndicator={false}
      contentContainerStyle={[styles.list, { paddingBottom: NAV_SPACE + insets.bottom }]}
    />
  );
}

const noTasks: Task[] = [];

function Diary({ day, onDay }: { day: string; onDay: (key: string) => void }) {
  const { tasks, folders } = useStore();
  const { start } = useCard();
  const row = useTaskRows();
  const insets = useSafeAreaInsets();
  const where = useMemo(() => ({ day }), [day]);
  usePlace(where, useCallback((d: Draft) => d.day === day, [day]));

  const byKey = useMemo(() => {
    const map = new Map<string, Task[]>();
    for (const t of tasks) if (!t.deleted_at && t.when_date) map.set(dayOf(t), [...(map.get(dayOf(t)) ?? []), t]);
    for (const list of map.values()) list.sort(byHour);
    return map;
  }, [tasks]);
  const colors = useMemo(() => new Map(folders.map((f) => [f.id, toneOf(f).dot])), [folders]);
  const items = byKey.get(day) ?? noTasks;
  const name = longDay(day);

  return (
    <>
      <Calendar day={day} onDay={onDay} tasksOn={(key) => byKey.get(key) ?? noTasks} colorOf={(t) => colors.get(t.folder_id ?? '') ?? toneOf(null).dot} />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={[styles.day, { paddingBottom: NAV_SPACE + insets.bottom }]}>
        <View style={styles.dayHead}>
          <Words accessibilityRole="header" weight="display" size={19} line={24} style={{ flexShrink: 1 }}>{name[0].toUpperCase() + name.slice(1)}</Words>
          <Words size={13} color={C.sec}>{countOf(items.length)}</Words>
        </View>
        {items.map((t) => row(t, hourOf(t)))}
        <Dashed title="Nova tarefa neste dia" onPress={() => start({ day })} />
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  tabs: { flexDirection: 'row', borderRadius: 22, backgroundColor: C.card },
  tab: { width: 44, height: 44, padding: 4 },
  pill: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  list: { paddingHorizontal: 16, paddingTop: 8, gap: 10 },
  group: { flexDirection: 'row', gap: 8 },
  when: { width: 66, minHeight: 48, paddingLeft: 8 },
  items: { flex: 1, minWidth: 0, gap: 4 },
  none: { minHeight: 48, paddingLeft: 16, justifyContent: 'center' },
  day: { paddingHorizontal: 16, paddingTop: 2, gap: 6 },
  dayHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', paddingHorizontal: 8, paddingBottom: 4 },
});
