import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { NoteRow } from '@/components/NoteRow';
import { addDays, startOfDay } from '@/lib/dates';
import { linkedTaskIds, parseLine } from '@/lib/markdown';
import { live, noteExcerpt, useStore } from '@/lib/store';
import type { Note } from '@/lib/types';
import { radius, space } from '@/theme/tokens';
import { useColors } from '@/theme/theme';
import { Button, Empty, Field, Icon, Page, SectionHeader, TitleIcon } from '@/ui';

const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Há quanto tempo se mexeu na nota: os grupos da lista. */
function period(iso: string, today: Date): string {
  const at = new Date(iso);
  if (at >= today) return 'Hoje';
  if (at >= addDays(today, -7)) return 'Últimos 7 dias';
  if (at >= addDays(today, -30)) return 'Últimos 30 dias';
  return 'Mais antigas';
}

/** A linha do texto onde está o que se procurou; se só o nome bate, a primeira. */
const foundIn = (note: Note, q: string) =>
  note.body.split('\n').map((l) => parseLine(l.trim()).text.trim()).find((t) => fold(t).includes(q)) ?? noteExcerpt(note);

/**
 * As notas: uma lista só, da última mexida para a mais antiga, cada nota uma
 * vez. A pesquisa procura no nome, no texto e no nome da pasta.
 */
export default function Notes() {
  const c = useColors();
  const { notes, folders, tasks, addNote } = useStore();
  const [query, setQuery] = useState('');

  const all = live(notes).sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  const q = fold(query.trim());
  const folderName = (n: Note) => folders.find((f) => f.id === n.folder_id && !f.deleted_at)?.name ?? '';
  const found = q ? all.filter((n) => [n.title, n.body, folderName(n)].some((s) => fold(s).includes(q))) : [];
  const undone = new Set(tasks.filter((t) => !t.deleted_at && !t.is_completed).map((t) => t.id));
  const openCount = (n: Note) => new Set(linkedTaskIds(n.body).filter((id) => undone.has(id))).size;

  const today = startOfDay(new Date());
  const groups = new Map<string, Note[]>();
  for (const n of all) {
    const key = period(n.updated_at, today);
    groups.set(key, [...(groups.get(key) ?? []), n]);
  }

  return (
    <Page
      title="Notas"
      icon={<TitleIcon name="document-text-outline" />}
      actions={
        <>
          <View style={[styles.search, { backgroundColor: c.chip }]}>
            <Icon name="search" size={14} color="textTertiary" />
            <Field bare value={query} onChangeText={setQuery} placeholder="Procurar nas notas" style={{ flex: 1 }} />
          </View>
          <Button kind="primary" icon="add" title="Nova nota" onPress={() => router.navigate(`/note/${addNote().id}`)} style={styles.newNote} />
        </>
      }>
      {q ? (
        found.length ? (
          found.map((n) => <NoteRow key={n.id} note={n} excerpt={foundIn(n, q)} place open={openCount(n)} />)
        ) : (
          <Empty icon="search-outline" label="Nenhuma nota tem isto" />
        )
      ) : all.length === 0 ? (
        <Empty icon="document-text-outline" label="Ainda não há notas" />
      ) : (
        [...groups].map(([title, list], i) => (
          <View key={title}>
            <SectionHeader title={title} style={[{ paddingBottom: 4 }, i === 0 && { marginTop: 0 }]} />
            {list.map((n) => (
              <NoteRow key={n.id} note={n} excerpt={noteExcerpt(n)} place open={openCount(n)} />
            ))}
          </View>
        ))
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  search: { flexDirection: 'row', alignItems: 'center', gap: space[2], width: 220, height: 28, paddingHorizontal: space[3], borderRadius: radius.sm },
  newNote: { minHeight: 26, paddingHorizontal: 9, paddingRight: 10, gap: 4 },
});
