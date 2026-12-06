import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, type ReactNode } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View, type GestureResponderEvent, type TextStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { NoteBody, type NoteBodyHandle } from '@/components/NoteBody';
import { areaOf, folderIcon } from '@/lib/folders';
import { relativeAge } from '@/lib/dates';
import { byListOrder } from '@/lib/lists';
import { linkedTaskIds, serialize } from '@/lib/markdown';
import { rememberRecent } from '@/lib/recent';
import { byOrder, live, useStore } from '@/lib/store';
import { ParaCategory, type Note } from '@/lib/types';
import { useTrash } from '@/lib/useTrash';
import { layout, space } from '@/theme/tokens';
import { useColors } from '@/theme/theme';
import { Anchored, Empty, Field, Icon, IconButton, Menu, MenuItem, Page, Text, useIsWide } from '@/ui';

type Hover = { pressed: boolean; hovered?: boolean };

/**
 * Uma nota é uma página: o título grande e o texto, escritos no sítio. A pasta
 * e o responsável ficam numa linha discreta por cima; as tarefas que
 * nasceram da nota, por baixo.
 */
export default function NoteScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const store = useStore();
  // Para os "Recentes" da pesquisa.
  useEffect(() => {
    if (id) rememberRecent({ kind: 'note', id });
  }, [id]);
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
  // As tarefas da nota vivem no texto. As que ficaram ligadas à nota de antes
  // (a secção "Tarefas" que havia por baixo) passam para o fim do texto.
  const inBody = new Set(linkedTaskIds(note.body));
  const strays = store.tasks.filter((t) => t.note_id === note.id && !t.deleted_at && !inBody.has(t.id)).sort(byListOrder);
  const strayKey = strays.map((t) => t.id).join();
  useEffect(() => {
    if (!strays.length) return;
    const lines = strays.map((t) => serialize({ kind: 'check', text: t.title || 'Nova tarefa', checked: t.is_completed, n: 0, taskId: t.id }));
    const body = note.body.trimEnd();
    store.updateNote(note.id, { body: body ? `${body}\n${lines.join('\n')}` : lines.join('\n') });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [note.id, strayKey]);
  const folders = live(store.folders).filter((f) => f.category !== ParaCategory.Archive).sort(byOrder);
  const folder = folders.find((f) => f.id === note.folder_id);
  const inset = wide ? layout.pageInsetWide : layout.pageInsetPhone;
  const dot = areaOf(folder?.id, store.folders)?.color_hex || c.textQuaternary;
  const allTasks = store.tasks.filter((t) => inBody.has(t.id) && !t.deleted_at);
  const open = allTasks.filter((t) => !t.is_completed).length;
  const back = () => (router.canGoBack() ? router.back() : router.navigate('/notes'));

  return (
    <ScrollView style={{ flex: 1, backgroundColor: c.bg }} contentContainerStyle={{ paddingBottom: 160 }} keyboardShouldPersistTaps="handled">
      {/* A barra de cima: de onde se veio, quando se mexeu e as opções. */}
      <View style={[styles.bar, { paddingTop: wide ? 0 : insets.top, paddingHorizontal: wide ? space[6] : inset - space[2] }, wide && { borderBottomColor: c.separator, borderBottomWidth: StyleSheet.hairlineWidth }]}>
        <Pressable onPress={back} accessibilityRole="link" accessibilityLabel="Voltar às notas" style={(state) => [styles.crumb, ((state as Hover).hovered || state.pressed) && { backgroundColor: c.hover }]}>
          {!wide && <Icon name="chevron-back" size={16} color="accentText" />}
          <Text variant="crumb" color={wide ? 'textTertiary' : 'accentText'}>Notas</Text>
        </Pressable>
        {wide && (
          <>
            <Icon name="chevron-forward" size={12} color="textQuaternary" />
            <Text variant="crumb" numberOfLines={1} style={{ flexShrink: 1, paddingHorizontal: space[1] }}>{note.title.trim() || 'Sem título'}</Text>
          </>
        )}
        <View style={{ flex: 1 }} />
        <Text variant="meta" color="textTertiary">Editada {relativeAge(note.updated_at)}</Text>
        <Anchored width={220} trigger={(open) => <IconButton icon="ellipsis-horizontal" label="Mais" size={16} color="textTertiary" onPress={open} />}>
          {(close) => (
            <Menu>
              <MenuItem
                icon="trash-outline"
                label="Apagar nota"
                destructive
                onPress={() => {
                  close();
                  trash('notes', note.id);
                  router.navigate('/notes');
                }}
              />
            </Menu>
          )}
        </Anchored>
      </View>

      <View style={[styles.column, { paddingHorizontal: inset, paddingTop: wide ? space[10] : space[5] }]}>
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
          style={[styles.title, Platform.OS === 'web' && ({ fieldSizing: 'content' } as TextStyle)]}
        />

        {/* A pasta (com a cor da área) e as tarefas da nota, por baixo do título. */}
        <View style={styles.chips}>
          <Anchored
            width={260}
            trigger={(open) => (
              <Chip onPress={open} label={folder ? `Mudar a pasta, agora ${folder.name}` : 'Escolher a pasta'}>
                {folder ? <View style={[styles.dot, { backgroundColor: dot }]} /> : <Icon name="folder-outline" size={13} color="textTertiary" />}
                <Text variant="control" color={folder ? 'textSecondary' : 'textTertiary'} numberOfLines={1}>{folder?.name || 'Sem pasta'}</Text>
              </Chip>
            )}>
            {(close) => (
              <Menu>
                <MenuItem icon="file-tray-outline" label="Sem pasta" checked={!note.folder_id} onPress={() => { update({ folder_id: null }); close(); }} />
                {folders.map((f) => (
                  <MenuItem key={f.id} icon={folderIcon(f)} label={f.name || 'Sem nome'} checked={note.folder_id === f.id} onPress={() => { update({ folder_id: f.id }); close(); }} />
                ))}
              </Menu>
            )}
          </Anchored>
          {allTasks.length > 0 && (
            <View style={[styles.chip, { borderColor: c.border }]}>
              <Icon name="checkmark-circle-outline" size={13} color="textTertiary" />
              <Text variant="control" color="textSecondary">
                {open ? `${open} por fazer` : 'Tarefas feitas'}
              </Text>
            </View>
          )}
        </View>
        <View style={[styles.rule, { backgroundColor: c.separator }]} />

        <NoteBody ref={body} note={note} />
      </View>

    </ScrollView>
  );
}

/** Uma etiqueta redonda por baixo do título; com `onPress`, abre um menu. */
function Chip({ onPress, label, children }: { onPress: (e: GestureResponderEvent) => void; label: string; children: ReactNode }) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={(state) => [styles.chip, { borderColor: (state as Hover).hovered || state.pressed ? c.borderHover : c.border }]}>
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: space[1], minHeight: 48 },
  crumb: { flexDirection: 'row', alignItems: 'center', gap: 2, height: 28, paddingHorizontal: space[2], borderRadius: 6 },
  column: { width: '100%', maxWidth: layout.readingWidth + layout.pageInsetWide * 2, alignSelf: 'center' },
  title: { fontSize: 34, lineHeight: 42, fontWeight: '700', letterSpacing: -0.7 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space[2], marginTop: space[3] },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 7, height: 26, paddingHorizontal: 10, borderRadius: 13, borderWidth: StyleSheet.hairlineWidth },
  dot: { width: 7, height: 7, borderRadius: 4 },
  rule: { height: StyleSheet.hairlineWidth, marginTop: space[6], marginBottom: space[6] },
});
