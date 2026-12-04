import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Button, Card, Chip, Dot, Empty, Field, Screen, T, useIsWide } from '@/components/ui';
import { relativeAge } from '@/lib/dates';
import { byOrder, live, noteExcerpt, noteTitle, useStore } from '@/lib/store';
import { ParaCategory } from '@/lib/types';
import { radius, space } from '@/theme/palette';
import { useColors } from '@/theme/theme';

type Filter = 'all' | 'loose' | 'resources' | string;

/** Todas as notas, em grelha, com filtro por pasta. */
export default function Notes() {
  const c = useColors();
  const wide = useIsWide();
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
    <Screen title="Notas" subtitle={`${shown.length} notas`} maxWidth={1180} actions={<Button title="Nova nota" icon="add" onPress={create} />}>
      <Field value={query} onChangeText={setQuery} placeholder="Procurar nas notas" />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm, paddingVertical: space.md }}>
        <Chip label="Todas" active={filter === 'all'} onPress={() => setFilter('all')} />
        <Chip label="Soltas" active={filter === 'loose'} onPress={() => setFilter('loose')} />
        <Chip label="Recursos" active={filter === 'resources'} onPress={() => setFilter('resources')} />
        {liveFolders.filter((f) => f.category !== ParaCategory.Resources && f.category !== ParaCategory.Archive).map((f) => (
          <Chip key={f.id} label={f.name} color={f.color_hex} active={filter === f.id} onPress={() => setFilter(f.id)} />
        ))}
      </ScrollView>
      {shown.length === 0 ? (
        <Card><Empty icon="document-text-outline" title={q ? 'Nada encontrado' : 'Sem notas'} message={q ? undefined : 'As notas são onde o trabalho é pensado. As tarefas nascem lá dentro.'} /></Card>
      ) : (
        <View style={styles.grid}>
          {shown.map((n) => {
            const folder = folders.find((f) => f.id === n.folder_id);
            const open = tasks.filter((t) => t.note_id === n.id && !t.deleted_at && !t.is_completed).length;
            return (
              <Pressable key={n.id} onPress={() => router.navigate(`/note/${n.id}`)} style={{ width: wide ? '32%' : '100%', flexGrow: wide ? 0 : 1 }}>
                {({ hovered }: { pressed: boolean; hovered?: boolean }) => (
                  <View style={[styles.card, { backgroundColor: c.card, borderColor: hovered ? c.lineStrong : c.line }]}>
                    <T variant="heading" numberOfLines={2}>{noteTitle(n)}</T>
                    <T variant="label" tone="textMuted" numberOfLines={3} style={{ flex: 1 }}>{noteExcerpt(n) || ' '}</T>
                    <View style={styles.meta}>
                      {folder && (
                        <View style={styles.metaItem}>
                          <Dot color={folder.color_hex} size={7} />
                          <T variant="caption" tone="textMuted" numberOfLines={1}>{folder.name}</T>
                        </View>
                      )}
                      {open > 0 && <T variant="caption" tone="accentText">{open} por fazer</T>}
                      <T variant="caption" tone="textFaint" style={{ marginLeft: 'auto' }}>{relativeAge(n.updated_at)}</T>
                    </View>
                  </View>
                )}
              </Pressable>
            );
          })}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: '2%', rowGap: space.md } as never,
  card: { borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.lg, padding: space.lg, gap: space.sm, minHeight: 150 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 4, maxWidth: 160 },
});
