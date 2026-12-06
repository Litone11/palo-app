import { router } from 'expo-router';
import { Pressable, StyleSheet } from 'react-native';

import { noteTitle } from '@/lib/store';
import type { Note } from '@/lib/types';
import { radius } from '@/theme/tokens';
import { useColors } from '@/theme/theme';
import { Icon, Text, type ColorName } from '@/ui';

type Hover = { pressed: boolean; hovered?: boolean };

/** Abre a nota onde a tarefa está metida. */
export const openNote = (note: Note) => router.navigate(`/note/${note.id}`);

/**
 * A nota de uma tarefa, onde quer que a tarefa apareça: o ícone e o nome, e
 * um clique abre a nota. `iconOnly` nos sítios apertados.
 */
export function NoteLink({ note, iconOnly, color = 'textTertiary', onOpen }: { note: Note; iconOnly?: boolean; color?: ColorName; onOpen?: () => void }) {
  const c = useColors();
  const title = noteTitle(note);
  return (
    <Pressable
      onPress={(e) => {
        e.stopPropagation?.();
        onOpen?.();
        openNote(note);
      }}
      accessibilityRole="link"
      accessibilityLabel={`Abrir a nota ${title}`}
      {...({ title: `Abrir a nota «${title}»` } as object)}
      style={(state) => [styles.link, ((state as Hover).hovered || state.pressed) && { backgroundColor: c.hover }]}>
      <Icon name="document-text-outline" size={12} color={color} />
      {!iconOnly && (
        <Text variant="meta" color={color} numberOfLines={1} style={styles.title}>{title}</Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  link: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 4, paddingVertical: 1, marginHorizontal: -2, borderRadius: radius.xs, flexShrink: 1, minWidth: 0, maxWidth: 180 },
  title: { flexShrink: 1 },
});
