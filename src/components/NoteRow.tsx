import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { NoteContextMenu } from '@/components/NoteMenu';
import { relativeAge } from '@/lib/dates';
import { areaOf } from '@/lib/folders';
import { noteTitle, useStore } from '@/lib/store';
import type { Note } from '@/lib/types';
import { radius, space, tabular } from '@/theme/tokens';
import { useColors } from '@/theme/theme';
import { Text, Touchable } from '@/ui';

/**
 * Uma nota numa lista, igual nas Notas, no Painel e nos projetos: o nome e, à
 * direita, a pasta (com a cor da área) e há quanto tempo se mexeu nela. Como
 * as tarefas, sem fios: só o fundo do hover. Com `excerpt`, leva por baixo do
 * nome uma linha do texto.
 */
export function NoteRow({ note, excerpt, place, open = 0 }: { note: Note; excerpt?: string; /** Mostra a pasta onde está. */ place?: boolean; /** Tarefas por fazer dentro da nota. */ open?: number }) {
  const c = useColors();
  const { folders } = useStore();
  const folder = place ? folders.find((f) => f.id === note.folder_id && !f.deleted_at) : undefined;
  const tall = excerpt !== undefined;
  return (
    <NoteContextMenu note={note} style={styles.frame}>
      <Touchable onPress={() => router.navigate(`/note/${note.id}`)} rounded={radius.button} accessibilityRole="link" style={[styles.row, tall && styles.tall]}>
        <View style={styles.main}>
          <Text variant={tall ? 'rowStrong' : 'row'} numberOfLines={1}>{noteTitle(note)}</Text>
          {excerpt ? <Text variant="row" color="textTertiary" numberOfLines={1}>{excerpt}</Text> : null}
        </View>
        {open > 0 && <Text variant="meta" color="textTertiary" style={[tabular, styles.fixed]}>{open} por fazer</Text>}
        {folder && (
          <View style={styles.place}>
            <View style={[styles.dot, { backgroundColor: areaOf(folder.id, folders)?.color_hex || c.textQuaternary }]} />
            <Text variant="meta" color="textTertiary" numberOfLines={1} style={{ flexShrink: 1 }}>{folder.name || 'Sem nome'}</Text>
          </View>
        )}
        <Text variant="meta" color="textTertiary" numberOfLines={1} style={[tabular, styles.age]}>{relativeAge(note.updated_at)}</Text>
      </Touchable>
    </NoteContextMenu>
  );
}

const styles = StyleSheet.create({
  frame: { paddingVertical: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[4], minHeight: 34, paddingVertical: 4, paddingHorizontal: space[1] },
  tall: { minHeight: 52, paddingVertical: 7 },
  main: { flex: 1, minWidth: 0, gap: 3 },
  fixed: { flexShrink: 0 },
  place: { flexDirection: 'row', alignItems: 'center', gap: 7, flexShrink: 1, maxWidth: 180 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  age: { minWidth: 58, textAlign: 'right', flexShrink: 0 },
});
