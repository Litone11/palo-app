import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { relativeAge } from '@/lib/dates';
import { byOrder, live, noteExcerpt, noteTitle, useStore } from '@/lib/store';
import { ParaCategory } from '@/lib/types';
import { space } from '@/theme/tokens';
import { useColors } from '@/theme/theme';
import { Empty, Field, Icon, IconButton, Page, Pill, Separator, Text, TitleIcon, Touchable } from '@/ui';

type Filter = 'all' | 'loose' | 'resources' | string;

/** Todas as notas numa coluna: título, primeira linha, quando se mexeu. */
export default function Notes() {
  const c = useColors();
  const { notes, folders, tasks, addNote } = useStore();
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const liveFolders = live(folders).sort(byOrder);
  const resourceIds = new Set(liveFolders.filter((f) => f.category === ParaCategory.Resources).map((f) => f.id));

  let shown = live(notes).sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  if (filter === 'loose') shown = shown.filter((n) => !n.folder_id);
  else if (filter === 'resources') shown = shown.filter((n) => n.folder_id && resourceIds.has(n.folder_id));
  else if (filter !== 'all') shown = shown.filter((n) => n.folder_id === filter);
  const q = query.trim().toLowerCase();
  if (q) shown = shown.filter((n) => n.title.toLowerCase().includes(q) || n.body.toLowerCase().includes(q));

  const create = () => {
    const folderId = filter !== 'all' && filter !== 'loose' && filter !== 'resources' ? filter : null;
    router.navigate(`/note/${addNote({ folder_id: folderId }).id}`);
  };

  return (
    <Page title="Notas" icon={<TitleIcon name="document-text" tint={c.evening} />} actions={<IconButton icon="create-outline" label="Nova nota" onPress={create} />}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 2 }} style={{ marginBottom: space[4], marginHorizontal: -space[2] }}>
        <Pill label="Todas" active={filter === 'all'} onPress={() => setFilter('all')} />
        <Pill label="Soltas" active={filter === 'loose'} onPress={() => setFilter('loose')} />
        <Pill label="Recursos" active={filter === 'resources'} onPress={() => setFilter('resources')} />
        {liveFolders.filter((f) => f.category !== ParaCategory.Resources && f.category !== ParaCategory.Archive).map((f) => (
          <Pill key={f.id} label={f.name} tint={f.color_hex} active={filter === f.id} onPress={() => setFilter(f.id)} />
        ))}
      </ScrollView>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2], marginBottom: space[3] }}>
        <Icon name="search" size={15} color="textTertiary" />
        <Field bare value={query} onChangeText={setQuery} placeholder="Procurar nas notas" style={{ flex: 1 }} />
      </View>
      <Separator />

      {shown.map((n) => {
        const folder = folders.find((f) => f.id === n.folder_id);
        const open = tasks.filter((t) => t.note_id === n.id && !t.deleted_at && !t.is_completed).length;
        const excerpt = noteExcerpt(n);
        return (
          <View key={n.id}>
            <Touchable onPress={() => router.navigate(`/note/${n.id}`)} style={styles.note}>
              <View style={styles.noteHead}>
                <Text variant="rowStrong" numberOfLines={1} style={{ flex: 1 }}>{noteTitle(n)}</Text>
                <Text variant="meta" color="textTertiary">{relativeAge(n.updated_at)}</Text>
              </View>
              {excerpt ? <Text variant="meta" color="textSecondary" numberOfLines={2}>{excerpt}</Text> : null}
              {(folder || open > 0) && (
                <View style={styles.noteMeta}>
                  {folder && (
                    <View style={styles.metaItem}>
                      <View style={[styles.dot, { backgroundColor: folder.color_hex }]} />
                      <Text variant="meta" color="textTertiary" numberOfLines={1}>{folder.name}</Text>
                    </View>
                  )}
                  {open > 0 && <Text variant="meta" color="accentText">{open} por fazer</Text>}
                </View>
              )}
            </Touchable>
            <Separator inset={space[2]} />
          </View>
        );
      })}
      {shown.length === 0 && <Empty icon={q ? 'search-outline' : 'document-text-outline'} />}
    </Page>
  );
}

const styles = StyleSheet.create({
  note: { paddingVertical: space[3], paddingHorizontal: space[2], gap: 3, marginVertical: 2 },
  noteHead: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  noteMeta: { flexDirection: 'row', alignItems: 'center', gap: space[3], marginTop: 3 },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 5, maxWidth: 200 },
  dot: { width: 7, height: 7, borderRadius: 4 },
});
