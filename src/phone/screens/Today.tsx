import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, View } from 'react-native';
import Animated, { LinearTransition } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { isInbox, isToday } from '@/lib/lists';
import { useStore } from '@/lib/store';
import type { Task } from '@/lib/types';

import { useCard, usePlace } from '../cardState';
import { dayDate, longDay, today, type Draft } from '../draft';
import { Glyph, Paw } from '../Glyphs';
import { Screen, SearchPress } from '../Header';
import { IconPress, Press, stamp, Words } from '../kit';
import { C } from '../look';
import { NAV_SPACE } from '../NavBar';
import { byHour, Dashed, dayOf, doneOn, hourOf, shortDayOf, useTaskRows } from '../rows';

type Row = { key: string; task?: Task; part?: 'clear' | 'inbox' | 'add' };

/** O que é para hoje e, no fim, a Entrada: o que ainda não tem dia nem projeto. */
export default function Today() {
  const { tasks, ready } = useStore();
  const { start } = useCard();
  const row = useTaskRows();
  const insets = useSafeAreaInsets();
  const [inboxOpen, setInboxOpen] = useState(false);
  const list = useRef<FlatList<Row>>(null);
  const day = today();

  const where = useMemo(() => ({ day }), [day]);
  const shows = useCallback((d: Draft) => (d.day ? d.day <= day : inboxOpen && !d.folder), [day, inboxOpen]);
  usePlace(where, shows);

  const now = dayDate(day);
  const mine = tasks.filter((t) => isToday(t, now) || (t.when_date && doneOn(t, now) && dayOf(t) <= day)).sort(byHour);
  const loose = tasks.filter((t) => isInbox(t) || (inboxOpen && !t.when_date && !t.folder_id && doneOn(t, now))).sort(byHour);
  const done = mine.filter((t) => t.is_completed).length;
  const waiting = loose.filter((t) => !t.is_completed).length;

  const rows: Row[] = [
    ...(done === mine.length ? [{ key: 'clear', part: 'clear' as const }] : []),
    ...mine.map((task) => ({ key: task.id, task })),
    { key: 'inbox', part: 'inbox' },
    ...(inboxOpen ? [...loose.map((task) => ({ key: task.id, task })), { key: 'add', part: 'add' as const }] : []),
  ];
  const inboxAt = rows.findIndex((r) => r.part === 'inbox');

  // Ao abrir a Entrada, a lista sobe para se ver o que abriu.
  useEffect(() => {
    if (!inboxOpen) return;
    const timer = setTimeout(() => list.current?.scrollToIndex({ index: inboxAt, viewOffset: 8, animated: true }), 80);
    return () => clearTimeout(timer);
    // Só quando se abre, e não sempre que a lista muda.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inboxOpen]);

  const render = ({ item }: { item: Row }) => {
    if (item.part === 'clear') return <Words size={14} line={19} color={C.sec} style={styles.clear}>{mine.length ? 'Está tudo feito por hoje.' : 'Nada marcado para hoje.'}</Words>;
    if (item.part === 'inbox') {
      return (
        <Press onPress={() => setInboxOpen(!inboxOpen)} accessibilityState={{ expanded: inboxOpen }} accessibilityLabel={`Entrada, ${waiting} ${waiting === 1 ? 'tarefa' : 'tarefas'}`} style={styles.inbox}>
          <View style={styles.inboxIcon}><Glyph name="inbox" size={21} color={C.sec} /></View>
          <Words weight="display" size={19} line={24} style={{ flex: 1 }}>Entrada</Words>
          {waiting > 0 && <Words size={14} line={20} color={C.sec} style={{ paddingRight: 10 }}>{waiting}</Words>}
          <Glyph name={inboxOpen ? 'fold' : 'down'} size={20} color={C.sec} weight={2} />
        </Press>
      );
    }
    if (item.part === 'add') return <Dashed title="Nova tarefa na Entrada" onPress={() => start({})} />;
    const t = item.task!;
    return row(t, t.when_date && dayOf(t) < day ? shortDayOf(t) : hourOf(t));
  };

  const [weekday] = longDay(day).split(',');
  return (
    <Screen
      title="Hoje"
      beside={`${weekday}, ${now.getDate()} ${longDay(day).split(' de ')[1].slice(0, 3)}`}
      actions={<><SearchPress /><IconPress filled name="settings" label="Definições" onPress={() => router.push('/settings')} /></>}>
      {!ready ? (
        <ActivityIndicator color={C.sec} style={{ marginTop: 48 }} />
      ) : (
        <>
          {mine.length > 0 && <Trail done={done} total={mine.length} />}
          <Animated.FlatList
            ref={list}
            data={rows}
            keyExtractor={(r) => r.key}
            renderItem={render}
            itemLayoutAnimation={LinearTransition.duration(200)}
            skipEnteringExitingAnimations
            onScrollToIndexFailed={() => {}}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={[styles.list, { paddingBottom: NAV_SPACE + insets.bottom }]}
          />
        </>
      )}
    </Screen>
  );
}

const MAX_PAWS = 10;

/** O rasto do dia: uma pata por tarefa. Num dia muito cheio, dez patas fazem a conta do dia inteiro. */
function Trail({ done, total }: { done: number; total: number }) {
  const count = Math.min(total, MAX_PAWS);
  const filled = total <= MAX_PAWS ? done : done === total ? count : Math.min(count - 1, Math.ceil((done / total) * count));
  const text = `${done} de ${total} feitas`;
  return (
    <View style={styles.trail} accessible accessibilityLabel={text}>
      <View style={{ flexDirection: 'row', gap: Math.min(9, (240 - 24 * count) / Math.max(1, count - 1)) }}>
        {Array.from({ length: count }, (_, i) => (
          <View key={i} style={{ width: 24, height: 24, transform: [{ translateY: i % 2 ? 6 : -6 }, { rotate: i % 2 ? '100deg' : '80deg' }] }}>
            {i < filled ? <Animated.View key="on" entering={stamp}><Paw size={24} color={C.acc} /></Animated.View> : <Paw size={24} color={C.idle} />}
          </View>
        ))}
      </View>
      <Words size={13} color={C.sec}>{text}</Words>
    </View>
  );
}

const styles = StyleSheet.create({
  trail: { height: 56, paddingHorizontal: 24, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  list: { paddingHorizontal: 16, paddingTop: 4, gap: 6 },
  clear: { paddingHorizontal: 8, paddingVertical: 4 },
  inbox: { height: 48, marginTop: 6, paddingRight: 14, flexDirection: 'row', alignItems: 'center' },
  inboxIcon: { width: 48, alignItems: 'center' },
});
