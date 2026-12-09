import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, View, type ViewStyle } from 'react-native';

import { relativeAge } from '@/lib/dates';
import { areaOf } from '@/lib/folders';
import { linkedTaskIds } from '@/lib/markdown';
import { byOrder, live, noteExcerpt, noteTitle, useStore } from '@/lib/store';
import { type Folder, type Note } from '@/lib/types';
import { layout, radius, space, tabular } from '@/theme/tokens';
import { useColors } from '@/theme/theme';
import { Button, Card, Empty, Field, Icon, Page, Text, TitleIcon, Touchable, useIsWide } from '@/ui';
import { NoteContextMenu } from '@/components/NoteMenu';

const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const smooth = Platform.OS === 'web' ? ({ transitionProperty: 'border-color', transitionDuration: '150ms' } as object) : null;
type Hover = { pressed: boolean; hovered?: boolean };

const GROUP_GAP = space[8];
/** Três colunas de pastas no ecrã largo. */
const third = { width: `calc((100% - ${GROUP_GAP * 2}px) / 3)` } as unknown as ViewStyle;

/**
 * O painel das notas: as três mais recentes em cartões, e depois todas
 * arrumadas pela pasta onde estão, com as soltas no fim. Com texto na
 * pesquisa, passa a ser só a lista do que bate.
 */
export default function Notes() {
  const { notes, folders, tasks, addNote } = useStore();
  const wide = useIsWide();
  const [query, setQuery] = useState('');

  const all = live(notes).sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  const q = fold(query.trim());
  const found = q ? all.filter((n) => fold(n.title).includes(q) || fold(n.body).includes(q)) : [];
  const create = () => router.navigate(`/note/${addNote().id}`);
  const openCount = (n: Note) => {
    const ids = new Set(linkedTaskIds(n.body));
    return tasks.filter((t) => ids.has(t.id) && !t.deleted_at && !t.is_completed).length;
  };

  // As pastas pela ordem da sidebar; só as que têm notas. As soltas no fim.
  const groups: { folder: Folder | null; notes: Note[] }[] = live(folders)
    .sort(byOrder)
    .map((folder) => ({ folder, notes: all.filter((n) => n.folder_id === folder.id) }))
    .filter((g) => g.notes.length > 0);
  const loose = all.filter((n) => !n.folder_id || !folders.some((f) => f.id === n.folder_id && !f.deleted_at));
  if (loose.length) groups.push({ folder: null, notes: loose });

  const search = (
    <View style={[styles.search, wide ? { width: 240 } : styles.searchPhone]}>
      <Icon name="search" size={wide ? 14 : 16} color="textTertiary" />
      <Field bare value={query} onChangeText={setQuery} placeholder="Procurar nas notas" style={{ flex: 1 }} />
    </View>
  );

  return (
    <Page
      title="Notas"
      icon={<TitleIcon name="document-text-outline" />}
      width={layout.dashboardWidth}
      actions={
        <>
          {wide && search}
          {/* No telemóvel, um botão discreto: nada de azul cheio a pesar no cabeçalho. */}
          <Button kind={wide ? 'primary' : 'plain'} icon="add" title="Nova nota" onPress={create} style={wide ? styles.newNote : styles.newNotePhone} />
        </>
      }>
      {!wide && <View style={{ marginBottom: space[5] }}>{search}</View>}

      {q ? (
        <View>
          {found.map((n) => (
            <NoteRow key={n.id} note={n} wide={wide} />
          ))}
          {found.length === 0 && <Empty icon="search-outline" label="Nenhuma nota tem isto" />}
        </View>
      ) : all.length === 0 ? (
        <Empty icon="document-text-outline" label="Ainda não há notas" />
      ) : (
        <View style={{ gap: space[8] }}>
          {/* No telemóvel, os cartões repetiam as notas que já estão nas pastas por baixo. */}
          {wide && <View style={{ gap: space[3] }}>
            <Text variant="label" color="textTertiary">Recentes</Text>
            <View style={[styles.cards, !wide && { flexDirection: 'column' }]}>
              {all.slice(0, 3).map((n) => (
                <NoteCard key={n.id} note={n} folders={folders} open={openCount(n)} wide={wide} />
              ))}
              {wide && all.length < 3 && Array.from({ length: 3 - all.length }, (_, i) => <View key={i} style={{ flex: 1 }} />)}
            </View>
          </View>}

          <View style={[styles.groups, !wide && { flexDirection: 'column', flexWrap: 'nowrap', rowGap: space[6] }]}>
            {groups.map((g) => (
              <View key={g.folder?.id ?? 'loose'} style={wide ? third : { width: '100%' }}>
                <GroupHead folder={g.folder} folders={folders} count={g.notes.length} />
                <Card>
                  {g.notes.map((n) => (
                    <NoteRow key={n.id} note={n} line={wide} wide={wide} />
                  ))}
                </Card>
              </View>
            ))}
          </View>
        </View>
      )}
    </Page>
  );
}

/** A bolinha de uma pasta: a cor da área onde está (as cores só vivem nas áreas). */
function useDot(folder: Folder | null | undefined, folders: Folder[]) {
  const c = useColors();
  if (!folder) return null;
  return areaOf(folder.id, folders)?.color_hex || c.textQuaternary;
}

function NoteCard({ note, folders, open, wide }: { note: Note; folders: Folder[]; open: number; wide: boolean }) {
  const c = useColors();
  const folder = folders.find((f) => f.id === note.folder_id && !f.deleted_at);
  const dot = useDot(folder, folders);
  const excerpt = noteExcerpt(note);
  return (
    <NoteContextMenu note={note} style={wide ? { flex: 1 } : undefined}>
    <Pressable
      onPress={() => router.navigate(`/note/${note.id}`)}
      accessibilityRole="link"
      style={(state) => [styles.card, !wide && styles.cardPhone, smooth, { backgroundColor: c.card, borderColor: (state as Hover).hovered ? c.borderHover : c.border }]}>
      <Text variant="headline" numberOfLines={1}>{noteTitle(note)}</Text>
      <Text variant={wide ? 'body' : 'row'} color="textSecondary" numberOfLines={wide ? 3 : 2} style={wide ? { flex: 1 } : undefined}>{excerpt || ' '}</Text>
      <View style={styles.cardFoot}>
        {dot && <View style={[styles.dot, { backgroundColor: dot }]} />}
        <Text variant="meta" color="textTertiary" numberOfLines={1} style={{ flexShrink: 1 }}>{folder?.name || 'Sem pasta'}</Text>
        <View style={{ flex: 1 }} />
        {open > 0 && <Text variant="meta" color="accentText" style={tabular}>{open} por fazer</Text>}
        <Text variant="meta" color="textTertiary" style={tabular}>{relativeAge(note.updated_at)}</Text>
      </View>
    </Pressable>
    </NoteContextMenu>
  );
}

function GroupHead({ folder, folders, count }: { folder: Folder | null; folders: Folder[]; count: number }) {
  const dot = useDot(folder, folders);
  return (
    <View style={styles.groupHead}>
      {dot && <View style={[styles.dot, { backgroundColor: dot }]} />}
      <Text variant="label" color="textTertiary" numberOfLines={1} style={{ flex: 1 }}>{folder ? folder.name || 'Sem nome' : 'Sem pasta'}</Text>
      <Text variant="label" color="textTertiary" style={tabular}>{count}</Text>
    </View>
  );
}

function NoteRow({ note, line, wide }: { note: Note; line?: boolean; wide: boolean }) {
  const c = useColors();
  return (
    <NoteContextMenu note={note}>
    <Touchable
      onPress={() => router.navigate(`/note/${note.id}`)}
      style={[styles.row, !wide && styles.rowPhone, line && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.separator, borderRadius: 0 }]}>
      <Text variant="row" numberOfLines={1} style={{ flex: 1 }}>{noteTitle(note)}</Text>
      <Text variant="meta" color="textTertiary" style={tabular}>{relativeAge(note.updated_at)}</Text>
    </Touchable>
    </NoteContextMenu>
  );
}

const styles = StyleSheet.create({
  search: { flexDirection: 'row', alignItems: 'center', gap: space[2], height: 28, paddingHorizontal: space[3], borderRadius: radius.sm, backgroundColor: 'rgba(128,128,128,0.10)' },
  searchPhone: { height: 40, borderRadius: radius.button },
  newNotePhone: { minHeight: 36, paddingHorizontal: 12, gap: 4 },
  cardPhone: { flexGrow: 0, flexShrink: 0, flexBasis: 'auto', minHeight: 0, padding: space[4], gap: 6 },
  rowPhone: { minHeight: 44, paddingHorizontal: 0 },
  newNote: { minHeight: 26, paddingHorizontal: 9, paddingRight: 10, gap: 4 },
  cards: { flexDirection: 'row', gap: space[3] },
  card: { flex: 1, minHeight: 150, padding: space[4], gap: space[2], borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth },
  cardFoot: { flexDirection: 'row', alignItems: 'center', gap: space[2], marginTop: space[1] },
  dot: { width: 7, height: 7, borderRadius: 4 },
  groups: { flexDirection: 'row', flexWrap: 'wrap', columnGap: GROUP_GAP, rowGap: GROUP_GAP },
  groupHead: { flexDirection: 'row', alignItems: 'center', gap: space[2], paddingBottom: space[2] },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[3], minHeight: 36, paddingHorizontal: space[1] },
});
