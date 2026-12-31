import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { live, useStore } from '@/lib/store';
import type { Note } from '@/lib/types';

import { usePlace } from '../cardState';
import { byArea, nameOf, Pill } from '../folders';
import { Screen, SearchPress } from '../Header';
import { Words } from '../kit';
import { C } from '../look';
import { NAV_SPACE } from '../NavBar';
import { NoteCard } from '../NoteCard';

const where = {};
const shows = () => false;
const PAGE = 30;

/** Duas colunas que crescem a par: cada nota vai para a que estiver mais curta. */
function columns(notes: Note[]): [Note[], Note[]] {
  const out: [Note[], Note[]] = [[], []];
  const tall = [0, 0];
  for (const n of notes) {
    const i = tall[1] < tall[0] ? 1 : 0;
    out[i].push(n);
    tall[i] += 90 + Math.min(320, n.title.length + n.body.length);
  }
  return out;
}

/** As notas, da última mexida para a mais antiga, na cor do projeto de cada uma. */
export default function Notes() {
  const { notes, folders, tasks, ready, addNote } = useStore();
  const insets = useSafeAreaInsets();
  const [picked, setPicked] = useState('');
  const [shown, setShown] = useState(PAGE);

  const all = useMemo(() => live(notes).sort((a, b) => b.updated_at.localeCompare(a.updated_at)), [notes]);
  const used = new Set(all.map((n) => n.folder_id));
  const chips = byArea(folders).filter((f) => used.has(f.id));
  const filter = chips.some((f) => f.id === picked) ? picked : '';
  const list = filter ? all.filter((n) => n.folder_id === filter) : all;
  const [first, ...rest] = list.slice(0, shown);

  // Aqui o "+" é uma nota nova, no projeto que se está a ver.
  const more = useMemo(() => ({ plus: () => router.push(`/note/${addNote({ folder_id: filter || null }).id}?fresh=1`) }), [addNote, filter]);
  usePlace(where, shows, more);

  const places = useMemo(() => new Map(folders.map((f) => [f.id, f])), [folders]);
  const byId = useMemo(() => new Map(live(tasks).map((t) => [t.id, t])), [tasks]);
  const card = (n: Note, big?: boolean) => <NoteCard key={n.id} note={n} big={big} folder={places.get(n.folder_id ?? '')} taskOf={(id) => byId.get(id)} />;

  return (
    <Screen title="Notas" actions={<SearchPress only="note" />}>
      {!ready ? (
        <ActivityIndicator color={C.sec} style={{ marginTop: 48 }} />
      ) : (
        <ScrollView
          showsVerticalScrollIndicator={false}
          scrollEventThrottle={100}
          onScroll={({ nativeEvent: e }) => {
            if (shown < list.length && e.contentOffset.y + e.layoutMeasurement.height > e.contentSize.height - 600) setShown(shown + PAGE);
          }}
          contentContainerStyle={[styles.list, { paddingBottom: NAV_SPACE + insets.bottom }]}>
          {chips.length > 0 && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityLabel="Projeto" style={styles.chips} contentContainerStyle={{ gap: 8, paddingHorizontal: 16, paddingBottom: 4 }}>
              <Pill title="Todas" bg={C.card} on={!filter} onPress={() => setPicked('')} />
              {chips.map((f) => <Pill key={f.id} title={nameOf(f)} bg={C.card} on={filter === f.id} onPress={() => setPicked(f.id)} />)}
            </ScrollView>
          )}
          {!first && <Words line={21} color={C.sec} style={{ paddingHorizontal: 8 }}>Ainda não há notas. Carrega em + para escrever a primeira.</Words>}
          {first && card(first, true)}
          {rest.length > 0 && (
            <View style={styles.columns}>
              {columns(rest).map((c, i) => <View key={i} style={styles.column}>{c.map((n) => card(n))}</View>)}
            </View>
          )}
        </ScrollView>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: 16, paddingTop: 8, gap: 10 },
  chips: { marginHorizontal: -16, flexGrow: 0 },
  columns: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  column: { flex: 1, minWidth: 0, gap: 10 },
});
