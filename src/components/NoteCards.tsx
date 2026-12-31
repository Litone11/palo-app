import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { NoteContextMenu } from '@/components/NoteMenu';
import { relativeAge } from '@/lib/dates';
import { parseLine, type Block } from '@/lib/markdown';
import { noteTitle, useStore } from '@/lib/store';
import type { Note } from '@/lib/types';
import { radius, space, tabular } from '@/theme/tokens';
import { useColors } from '@/theme/theme';
import { Icon, Text } from '@/ui';

const smooth = Platform.OS === 'web' ? ({ transitionProperty: 'background-color, border-color', transitionDuration: '150ms' } as object) : null;
type Hover = { pressed: boolean; hovered?: boolean };

const COLUMNS = 3;
/** Duas filas; o resto a pedido, para as notas não empurrarem a página. */
const SHOWN = COLUMNS * 2;
/** Quantas linhas da nota cabem no cartão. O primeiro parágrafo fica com as que sobrarem, duas no mínimo. */
const LINES = 5;

/**
 * As notas de um projeto ou de uma área. Uma nota é para ler, não para
 * riscar: em vez de uma linha como as das tarefas, um cartão com o princípio
 * da página, tal como está escrita (títulos, pontos, vistos). `place` diz de
 * que projeto é cada uma, nas notas de uma área.
 */
export function NoteCards({ notes, place }: { notes: Note[]; place?: boolean }) {
  const [all, setAll] = useState(false);
  if (notes.length === 0) return <Text variant="meta" color="textQuaternary">Ainda não há notas aqui.</Text>;
  const shown = all ? notes : notes.slice(0, SHOWN);
  const rows = Array.from({ length: Math.ceil(shown.length / COLUMNS) }, (_, r) => Array.from({ length: COLUMNS }, (_, i) => shown[r * COLUMNS + i] ?? null));
  return (
    <View style={styles.rows}>
      {rows.map((row, r) => (
        <View key={row[0]?.id ?? r} style={styles.cols}>
          {row.map((n, i) => (n ? <NoteCard key={n.id} note={n} place={place} /> : <View key={i} style={styles.host} />))}
        </View>
      ))}
      {notes.length > SHOWN && (
        <Pressable onPress={() => setAll(!all)} accessibilityRole="button" style={styles.more}>
          <Text variant="control" color="textTertiary">{all ? 'Mostrar menos' : `Mostrar todas (${notes.length})`}</Text>
        </Pressable>
      )}
    </View>
  );
}

function NoteCard({ note, place }: { note: Note; place?: boolean }) {
  const c = useColors();
  const { folders, tasks } = useStore();
  const blocks = note.body.split('\n').map((l) => parseLine(l.trim())).filter((b) => b.text.trim()).slice(0, LINES);
  const lead = blocks.slice(0, LINES - 1).findIndex((b) => b.kind === 'p');
  const lines = lead < 0 ? blocks : blocks.slice(0, LINES - 1);
  const project = place ? folders.find((f) => f.id === note.folder_id && f.parent_area_id) : undefined;
  return (
    <NoteContextMenu note={note} style={styles.host}>
      <Pressable
        onPress={() => router.navigate(`/note/${note.id}`)}
        accessibilityRole="link"
        accessibilityLabel={`${noteTitle(note)}, editada ${relativeAge(note.updated_at)}`}
        style={(state) => {
          const on = (state as Hover).hovered || state.pressed;
          return [styles.card, smooth, { backgroundColor: on ? c.surface : c.card, borderColor: on ? c.borderHover : c.border }];
        }}>
        <Text variant="rowStrong" numberOfLines={1}>{noteTitle(note)}</Text>
        <View style={styles.page}>
          {lines.length === 0 && <Text variant="meta" color="textQuaternary">Sem texto</Text>}
          {lines.map((b, i) => (
            <Line key={i} block={b} room={i === lead ? LINES + 1 - lines.length : 1} done={b.checked || !!tasks.find((t) => t.id === b.taskId)?.is_completed} />
          ))}
        </View>
        <View style={styles.foot}>
          <Text variant="small" color="textTertiary" numberOfLines={1} style={{ flex: 1 }}>{project?.name ?? ''}</Text>
          <Text variant="small" color="textTertiary" style={tabular}>{relativeAge(note.updated_at)}</Text>
        </View>
      </Pressable>
    </NoteContextMenu>
  );
}

/** Uma linha da nota em ponto pequeno, com a marca do que é. */
function Line({ block: b, room, done }: { block: Block; room: number; done: boolean }) {
  const c = useColors();
  const heading = b.kind === 'h1' || b.kind === 'h2' || b.kind === 'h3';
  const check = b.kind === 'check';
  return (
    <View style={styles.line}>
      {check ? (
        <View style={[styles.box, { borderColor: c.control }, done && { backgroundColor: c.control }]}>{done && <Icon name="checkmark" size={8} color="text" />}</View>
      ) : b.kind === 'bullet' || b.kind === 'number' ? (
        <View style={[styles.dot, { backgroundColor: c.textTertiary }]} />
      ) : b.kind === 'quote' ? (
        <View style={[styles.bar, { backgroundColor: c.control }]} />
      ) : null}
      <Text
        variant="meta"
        color={heading ? 'text' : check && done ? 'textQuaternary' : 'textSecondary'}
        numberOfLines={room}
        style={[styles.text, heading && styles.heading, check && done && styles.done]}>
        {b.text.trim()}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  rows: { gap: space[3] },
  cols: { flexDirection: 'row', gap: space[3] },
  host: { flex: 1, flexBasis: 0, minWidth: 0 },
  card: { flex: 1, minWidth: 0, height: 174, paddingTop: 13, paddingBottom: 11, paddingHorizontal: 14, gap: 8, borderRadius: radius.md, borderWidth: 1 },
  // A página acaba onde acaba o cartão: o que não couber fica por ler lá dentro.
  page: { flex: 1, gap: 4, overflow: 'hidden' },
  line: { flexDirection: 'row', alignItems: 'flex-start', gap: 7 },
  text: { flex: 1, lineHeight: 17 },
  heading: { fontWeight: '600' },
  done: { textDecorationLine: 'line-through' },
  box: { width: 11, height: 11, marginTop: 3, borderRadius: 3, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 4, height: 4, borderRadius: 2, marginTop: 7, marginHorizontal: 3 },
  bar: { width: 2, alignSelf: 'stretch', borderRadius: 1, marginRight: 1 },
  foot: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  more: { alignSelf: 'flex-start', paddingVertical: 4, paddingHorizontal: 8, marginLeft: -8 },
});
