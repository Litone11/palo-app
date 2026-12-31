import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import type { Block } from '@/lib/markdown';
import { noteTitle } from '@/lib/store';
import type { Folder, Note, Task } from '@/lib/types';

import { Paw } from './Glyphs';
import { Press, Words } from './kit';
import { C, toneOf, type Tone } from './look';
import { ago, blockOf, numbers, toLines } from './noteText';

/** O princípio da nota, tal como lá está: títulos, listas e tarefas. Fica de fora o que está no lixo. */
function start(note: Note, taskOf: (id: string) => Task | undefined, max: number) {
  const all = toLines(note.body).map(blockOf).filter((b) => !b.taskId || taskOf(b.taskId));
  const count = numbers(all);
  return all.map((b, i) => ({ b, n: count[i], task: b.taskId ? taskOf(b.taskId) : undefined })).filter((x) => x.b.text.trim() || x.task).slice(0, max);
}

function Piece({ b, n, task, tone, lines }: { b: Block; n: number; task?: Task; tone: Tone; lines: number }) {
  if (b.kind[0] === 'h') return <Words size={14} line={20} weight="bold" numberOfLines={2}>{b.text}</Words>;
  if (b.kind === 'check') {
    const on = task ? task.is_completed : b.checked;
    return (
      <View style={styles.line}>
        <View style={[styles.box, on ? { backgroundColor: C.acc } : { borderWidth: 2, borderColor: tone.ring }]}>{on && <Paw size={12} color={C.on} />}</View>
        <Words size={14} line={19} color={on ? tone.soft : C.ink} numberOfLines={2} style={[{ flex: 1 }, on && { textDecorationLine: 'line-through' }]}>{task?.title ?? b.text}</Words>
      </View>
    );
  }
  const text = <Words size={14} line={20} color={tone.calm} numberOfLines={lines} style={{ flexShrink: 1 }}>{b.text}</Words>;
  if (b.kind === 'bullet') return <View style={styles.line}><View style={[styles.dot, { backgroundColor: tone.ring }]} />{text}</View>;
  if (b.kind === 'number') return <View style={styles.line}><Words size={14} line={20} color={tone.soft}>{`${n}.`}</Words>{text}</View>;
  return text;
}

/** Uma nota na cor do projeto dela. A `big` é a última em que se mexeu. */
export function NoteCard({ note, folder, taskOf, big }: { note: Note; folder?: Folder; taskOf: (id: string) => Task | undefined; big?: boolean }) {
  const tone = toneOf(folder);
  const title = noteTitle(note);
  const when = ago(note.updated_at);
  return (
    <Press onPress={() => router.push(`/note/${note.id}`)} accessibilityLabel={[title, folder?.name, when].filter(Boolean).join(', ')} style={[styles.card, { backgroundColor: tone.fill }]}>
      <Words weight="display" size={big ? 24 : 19} line={big ? 29 : 23} numberOfLines={3} style={{ letterSpacing: -0.3 }}>{title}</Words>
      {start(note, taskOf, big ? 6 : 4).map((x, i) => <Piece key={i} {...x} tone={tone} lines={big ? 3 : 4} />)}
      <Words size={13} line={17} color={tone.soft} style={{ paddingTop: 4 }}>{when}</Words>
    </Press>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 24, paddingVertical: 16, paddingHorizontal: 18, gap: 8 },
  line: { flexDirection: 'row', gap: 9 },
  box: { width: 18, height: 18, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 5, height: 5, borderRadius: 3, marginTop: 8 },
});
