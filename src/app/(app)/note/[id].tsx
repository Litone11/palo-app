import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Platform, StyleSheet, View, type TextStyle } from 'react-native';

import { DatePicker } from '@/components/DatePicker';
import { useOpenTask } from '@/components/Shell';
import { QuickAdd, TaskRow } from '@/components/tasks';
import { Card, Chip, Empty, Field, IconButton, Screen, Section, T, useIsWide } from '@/components/ui';
import { formatDue, relativeAge } from '@/lib/dates';
import { byDue, byOrder, live, useStore } from '@/lib/store';
import { ParaCategory } from '@/lib/types';
import { radius, space } from '@/theme/palette';
import { useColors } from '@/theme/theme';

/** Uma nota: o texto, e ao lado a pasta, o prazo e as tarefas que nasceram dela. */
export default function NoteScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = useColors();
  const wide = useIsWide();
  const openTask = useOpenTask();
  const store = useStore();
  const note = store.notes.find((n) => n.id === id);
  const [picking, setPicking] = useState(false);

  if (!note) {
    return (
      <Screen title="Nota" back={() => router.navigate('/notes')}>
        <Empty icon="document-text-outline" title={store.ready ? 'Esta nota já não existe' : 'A carregar…'} />
      </Screen>
    );
  }

  const update = (patch: Parameters<typeof store.updateNote>[1]) => store.updateNote(note.id, patch);
  const noteTasks = store.tasks.filter((t) => t.note_id === note.id && !t.deleted_at && !t.parent_id).sort(byDue);
  const folders = live(store.folders).filter((f) => f.category !== ParaCategory.Archive).sort(byOrder);

  const side = (
    <View style={{ gap: 0 }}>
      <Section title="Tarefas da nota" right={<T variant="caption" tone="textMuted">{noteTasks.filter((t) => !t.is_completed).length} por fazer</T>} style={{ marginTop: wide ? 0 : space.lg }}>
        <Card padded={false} style={{ overflow: 'hidden' }}>
          <View style={{ padding: space.sm }}>
            <QuickAdd noteId={note.id} folderId={note.folder_id} placeholder="Tarefa a partir desta nota…" />
          </View>
          {noteTasks.map((t) => <TaskRow key={t.id} task={t} showFolder={false} onOpen={(x) => openTask(x.id)} />)}
        </Card>
      </Section>
      <Section title="Pasta">
        <View style={styles.chips}>
          <Chip label="Nenhuma" active={!note.folder_id} onPress={() => update({ folder_id: null })} />
          {folders.map((f) => (
            <Chip key={f.id} label={f.name} color={f.color_hex} active={note.folder_id === f.id} onPress={() => update({ folder_id: f.id })} />
          ))}
        </View>
      </Section>
      <Section title="Prazo">
        <View style={styles.chips}>
          <Chip label={note.deadline ? formatDue(note.deadline, false) : 'Sem prazo'} icon="flag-outline" active={picking} onPress={() => setPicking(!picking)} />
          {note.deadline && <Chip label="Tirar" icon="close" onPress={() => update({ deadline: null })} />}
        </View>
        {picking && (
          <Card style={{ marginTop: space.sm, maxWidth: 340 }}>
            <DatePicker value={note.deadline ? new Date(note.deadline) : null} onChange={(d) => { update({ deadline: d.toISOString() }); setPicking(false); }} />
          </Card>
        )}
      </Section>
      <Section title="Responsável">
        <Field value={note.owner} onChangeText={(owner) => update({ owner })} placeholder="Quem responde por isto" />
      </Section>
    </View>
  );

  return (
    <Screen
      title={note.title.trim() || 'Nota sem título'}
      subtitle={`Editada ${relativeAge(note.updated_at)}`}
      back={() => (router.canGoBack() ? router.back() : router.navigate('/notes'))}
      maxWidth={1180}
      actions={<IconButton icon="trash-outline" label="Mandar para o lixo" onPress={() => { store.trash('notes', note.id); router.navigate('/notes'); }} />}>
      <View style={{ flexDirection: wide ? 'row' : 'column', gap: space.xl, alignItems: 'flex-start' }}>
        <View style={[styles.paper, { backgroundColor: c.card, borderColor: c.line, flex: wide ? 3 : undefined, width: wide ? undefined : '100%' }]}>
          <Field value={note.title} onChangeText={(title) => update({ title })} placeholder="Título" style={[styles.title, { color: c.text }]} />
          <Field
            value={note.body}
            onChangeText={(body) => update({ body })}
            placeholder="Escreve aqui. # para títulos, - para listas."
            multiline
            scrollEnabled={false}
            style={[styles.body, { color: c.textBody }, Platform.OS === 'web' && ({ fieldSizing: 'content' } as TextStyle)]}
          />
        </View>
        <View style={{ flex: wide ? 2 : undefined, width: wide ? undefined : '100%' }}>{side}</View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  paper: { borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.lg, padding: space.lg, minHeight: 420 },
  title: { borderWidth: 0, backgroundColor: 'transparent', fontSize: 22, fontWeight: '700', paddingHorizontal: 0 },
  body: { borderWidth: 0, backgroundColor: 'transparent', fontSize: 15.5, lineHeight: 24, paddingHorizontal: 0, minHeight: 340, textAlignVertical: 'top' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
