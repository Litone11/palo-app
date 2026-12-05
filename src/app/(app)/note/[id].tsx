import { router, useLocalSearchParams } from 'expo-router';
import { useRef } from 'react';
import { Platform, ScrollView, StyleSheet, View, type TextStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DatePicker } from '@/components/DatePicker';
import { NoteBody, type NoteBodyHandle } from '@/components/NoteBody';
import { TaskSection } from '@/components/TaskList';
import { QuickAdd } from '@/components/tasks';
import { folderIcon } from '@/lib/folders';
import { formatDue, relativeAge } from '@/lib/dates';
import { byListOrder } from '@/lib/lists';
import { linkedTaskIds } from '@/lib/markdown';
import { byOrder, live, noteTitle, useStore } from '@/lib/store';
import { ParaCategory, type Note } from '@/lib/types';
import { useTrash } from '@/lib/useTrash';
import { layout, space } from '@/theme/tokens';
import { useColors } from '@/theme/theme';
import { Anchored, Empty, Field, IconButton, Menu, MenuItem, Page, Pill, SectionHeader, Separator, Text, TitleIcon, TopBar, useIsWide } from '@/ui';

/**
 * Uma nota é uma página: o título grande e o texto, escritos no sítio. A pasta,
 * o prazo e o responsável ficam numa linha discreta por cima; as tarefas que
 * nasceram da nota, por baixo.
 */
export default function NoteScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const store = useStore();
  const note = store.notes.find((n) => n.id === id);
  if (!note) {
    return (
      <Page title="Nota" back={{ label: 'Notas', onPress: () => router.navigate('/notes') }}>
        <Empty icon="document-text-outline" label={store.ready ? 'Esta nota já não existe' : undefined} />
      </Page>
    );
  }
  return <NoteEditor note={note} />;
}

function NoteEditor({ note }: { note: Note }) {
  const c = useColors();
  const wide = useIsWide();
  const insets = useSafeAreaInsets();
  const store = useStore();
  const trash = useTrash();

  const body = useRef<NoteBodyHandle>(null);
  const update = (patch: Partial<Note>) => store.updateNote(note.id, patch);
  // As tarefas escritas no texto já aparecem lá; em baixo ficam as outras.
  const inBody = new Set(linkedTaskIds(note.body));
  const noteTasks = store.tasks.filter((t) => t.note_id === note.id && !t.deleted_at && !inBody.has(t.id)).sort(byListOrder);
  const folders = live(store.folders).filter((f) => f.category !== ParaCategory.Archive).sort(byOrder);
  const folder = folders.find((f) => f.id === note.folder_id);
  const inset = wide ? layout.pageInsetWide : layout.pageInsetPhone;

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
    {wide && <TopBar title={noteTitle(note)} icon={<TitleIcon name="document-text-outline" />} />}
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 160 }} keyboardShouldPersistTaps="handled">
      <View style={[styles.column, { paddingHorizontal: inset, paddingTop: wide ? 28 : insets.top + space[3] }]}>
        <View style={styles.toolbar}>
          <IconButton icon="chevron-back" label="Voltar" color="accentText" onPress={() => (router.canGoBack() ? router.back() : router.navigate('/notes'))} />
          <Text variant="meta" color="textTertiary" style={{ flex: 1 }}>Editada {relativeAge(note.updated_at)}</Text>
          <IconButton icon="trash-outline" label="Apagar nota" color="textTertiary" onPress={() => { trash('notes', note.id); router.navigate('/notes'); }} />
        </View>

        <View style={styles.meta}>
          <Anchored width={260} trigger={(open) => <Pill icon="folder-outline" label={folder?.name ?? 'Sem pasta'} onPress={open} />}>
            {(close) => (
              <Menu>
                <MenuItem icon="file-tray-outline" label="Sem pasta" checked={!note.folder_id} onPress={() => { update({ folder_id: null }); close(); }} />
                {folders.map((f) => (
                  <MenuItem key={f.id} icon={folderIcon(f)} label={f.name || 'Sem nome'} checked={note.folder_id === f.id} onPress={() => { update({ folder_id: f.id }); close(); }} />
                ))}
              </Menu>
            )}
          </Anchored>
          <Anchored width={300} trigger={(open) => <Pill icon="flag-outline" label={note.deadline ? `Prazo ${formatDue(note.deadline, false)}` : 'Prazo'} color={note.deadline ? 'text' : 'textSecondary'} onPress={open} />}>
            {(close) => (
              <>
                <View style={{ padding: space[3] }}>
                  <DatePicker value={note.deadline ? new Date(note.deadline) : null} onChange={(d) => { update({ deadline: d.toISOString() }); close(); }} />
                </View>
                {note.deadline && (
                  <>
                    <Separator />
                    <Menu>
                      <MenuItem icon="close-circle-outline" label="Tirar prazo" onPress={() => { update({ deadline: null }); close(); }} />
                    </Menu>
                  </>
                )}
              </>
            )}
          </Anchored>
          <View style={styles.owner}>
            <Field bare variant="meta" value={note.owner} onChangeText={(owner) => update({ owner })} placeholder="Responsável" style={{ minWidth: 90, color: c.textSecondary }} />
          </View>
        </View>

        <Field
          bare
          variant="largeTitle"
          value={note.title}
          onChangeText={(title) => {
            // Enter no título passa para o texto.
            if (!title.includes('\n')) return update({ title });
            update({ title: title.replace(/\n/g, '') });
            body.current?.focusStart();
          }}
          placeholder="Sem título"
          multiline
          scrollEnabled={false}
          autoFocus={!note.title && !note.body}
          style={[{ marginTop: space[4], marginBottom: space[3] }, Platform.OS === 'web' && ({ fieldSizing: 'content' } as TextStyle)]}
        />
        <NoteBody ref={body} note={note} />

        <SectionHeader title="Tarefas" />
        <TaskSection tasks={noteTasks} context="note">
          <QuickAdd defaults={{ note_id: note.id, folder_id: note.folder_id }} />
        </TaskSection>
      </View>

    </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  column: { width: '100%', maxWidth: layout.readingWidth + layout.pageInsetWide * 2, alignSelf: 'center' },
  toolbar: { flexDirection: 'row', alignItems: 'center', gap: space[2], marginLeft: -space[2] },
  meta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 2, marginTop: space[4], marginLeft: -space[2] },
  owner: { paddingHorizontal: space[2], height: 28, justifyContent: 'center' },
});
