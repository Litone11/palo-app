import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import type { Folder, Task } from '@/lib/types';

import { nameOf } from './folders';
import { Press, Words } from './kit';
import { toneOf, type Tone } from './look';
import { byDay } from './rows';

const MAX = 24;

/** Um pedaço por tarefa, as feitas primeiro. Com muitas tarefas, os pedaços fazem a conta do todo. */
export function Segments({ done, total, tone }: { done: number; total: number; tone: Tone }) {
  const n = Math.min(total, MAX);
  const filled = total <= MAX ? done : done === total ? n : Math.min(n - 1, Math.ceil((done / total) * n));
  return (
    <View style={styles.bar}>
      {Array.from({ length: n }, (_, i) => <View key={i} style={[styles.piece, { backgroundColor: i < filled ? tone.ring : tone.edge }]} />)}
    </View>
  );
}

/** Um projeto na cor dele: quanto está feito e a tarefa que vem a seguir. */
export function ProjectCard({ folder, tasks }: { folder: Folder; tasks: Task[] }) {
  const tone = toneOf(folder);
  const done = tasks.filter((t) => t.is_completed).length;
  const next = [...tasks].sort(byDay)[0];
  const text = !next ? 'Sem tarefas' : next.is_completed ? 'Tudo feito' : next.title || 'Sem nome';
  return (
    <Press onPress={() => router.push(`/folder/${folder.id}`)} accessibilityLabel={`${nameOf(folder)}, ${done} de ${tasks.length} feitas. ${text}`} style={[styles.card, { backgroundColor: tone.fill }]}>
      <View style={styles.head}>
        <Words weight="display" size={19} line={24} numberOfLines={2} style={{ flex: 1, letterSpacing: -0.2 }}>{nameOf(folder)}</Words>
        {tasks.length > 0 && <Words size={13} line={17} color={tone.soft}>{`${done} de ${tasks.length}`}</Words>}
      </View>
      <Words size={14} line={19} color={tone.soft} numberOfLines={1}>{text}</Words>
      {tasks.length > 0 && <Segments done={done} total={tasks.length} tone={tone} />}
    </Press>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 24, paddingTop: 14, paddingHorizontal: 18, paddingBottom: 16, gap: 6 },
  head: { flexDirection: 'row', alignItems: 'baseline', gap: 12 },
  bar: { flexDirection: 'row', gap: 4, paddingTop: 4 },
  piece: { flex: 1, height: 6, borderRadius: 3 },
});
