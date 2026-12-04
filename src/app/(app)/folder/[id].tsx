import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { DatePicker } from '@/components/DatePicker';
import { useOpenTask } from '@/components/Shell';
import { QuickAdd, TaskRow } from '@/components/tasks';
import { Button, Card, Chip, Dot, Empty, Field, IconButton, ProgressBar, Screen, Section, T, useIsWide } from '@/components/ui';
import { formatDue, relativeAge } from '@/lib/dates';
import { folderNotes, folderTasks, lastActivity, progress } from '@/lib/folders';
import { byDue, byOrder, live, noteExcerpt, noteTitle, useStore } from '@/lib/store';
import { ParaCategory, ProjectStatus, categoryName, folderColors, statusName, type Folder } from '@/lib/types';
import { space } from '@/theme/palette';
import { useColors } from '@/theme/theme';

const singular: Record<ParaCategory, string> = {
  [ParaCategory.Projects]: 'Projeto',
  [ParaCategory.Areas]: 'Área',
  [ParaCategory.Resources]: 'Recurso',
  [ParaCategory.Archive]: 'Arquivado',
};

/**
 * A página de uma pasta. Área, projeto e recurso partilham-na: o que muda é o
 * que se mostra — uma área lista os projetos que tem dentro, um projeto tem
 * estado e prazo.
 */
export default function FolderScreen() {
  const { id, category } = useLocalSearchParams<{ id: string; category?: string }>();
  const store = useStore();
  const created = useRef(false);

  // "/folder/new" cria a pasta e passa para a página dela já com o nome a editar.
  useEffect(() => {
    if (id !== 'new' || created.current) return;
    created.current = true;
    const cat = Number(category ?? 0) as ParaCategory;
    const folder = store.addFolder({ name: '', category: cat, color_hex: folderColors[store.folders.length % folderColors.length] });
    router.replace(`/folder/${folder.id}?edit=1`);
  }, [id, category, store]);

  const folder = store.folders.find((f) => f.id === id);
  if (!folder) {
    return (
      <Screen title="Pasta" back={() => router.navigate('/')}>
        <Empty icon="folder-outline" title={id === 'new' || !store.ready ? 'A carregar…' : 'Esta pasta já não existe'} />
      </Screen>
    );
  }
  return <FolderPage folder={folder} />;
}

function FolderPage({ folder }: { folder: Folder }) {
  const c = useColors();
  const wide = useIsWide();
  const openTask = useOpenTask();
  const params = useLocalSearchParams<{ edit?: string }>();
  const store = useStore();
  const [editing, setEditing] = useState(params.edit === '1' || !folder.name);
  const [picking, setPicking] = useState(false);
  const [showDone, setShowDone] = useState(false);

  const update = (patch: Partial<Folder>) => store.updateFolder(folder.id, patch);
  const isArea = folder.category === ParaCategory.Areas;
  const isProject = folder.category === ParaCategory.Projects;
  const all = folderTasks(folder, store.folders, store.tasks);
  const own = all.filter((t) => t.folder_id === folder.id);
  const open = own.filter((t) => !t.is_completed).sort(byDue);
  const done = own.filter((t) => t.is_completed);
  const notes = folderNotes(folder, store.folders, store.notes).sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  const children = live(store.folders).filter((f) => f.parent_area_id === folder.id).sort(byOrder);
  const areas = live(store.folders).filter((f) => f.category === ParaCategory.Areas && f.id !== folder.id);
  const p = progress(all);

  const settings = (
    <Card style={{ gap: space.md }}>
      <Field value={folder.name} onChangeText={(name) => update({ name })} placeholder={`Nome do ${singular[folder.category].toLowerCase()}`} autoFocus={!folder.name} />
      <View style={styles.chips}>
        {[ParaCategory.Projects, ParaCategory.Areas, ParaCategory.Resources].map((cat) => (
          <Chip key={cat} label={singular[cat]} active={folder.category === cat} onPress={() => update({ category: cat, ...(cat !== ParaCategory.Projects ? { parent_area_id: null } : {}) })} />
        ))}
      </View>
      <View style={styles.chips}>
        {folderColors.map((hex) => (
          <Pressable key={hex} onPress={() => update({ color_hex: hex })} accessibilityLabel={`Cor ${hex}`} style={[styles.swatch, { backgroundColor: hex, borderColor: folder.color_hex === hex ? c.text : 'transparent' }]} />
        ))}
      </View>
      {isProject && areas.length > 0 && (
        <View style={{ gap: space.sm }}>
          <T variant="eyebrow" tone="textMuted">Dentro da área</T>
          <View style={styles.chips}>
            <Chip label="Nenhuma" active={!folder.parent_area_id} onPress={() => update({ parent_area_id: null })} />
            {areas.map((a) => <Chip key={a.id} label={a.name} color={a.color_hex} active={folder.parent_area_id === a.id} onPress={() => update({ parent_area_id: a.id })} />)}
          </View>
        </View>
      )}
      <View style={[styles.chips, { justifyContent: 'space-between' }]}>
        <Button title="Apagar" kind="danger" icon="trash-outline" onPress={() => { store.trash('folders', folder.id); router.navigate('/'); }} />
        <Button title="Feito" onPress={() => setEditing(false)} disabled={!folder.name.trim()} />
      </View>
    </Card>
  );

  const side = (
    <View>
      {isProject && (
        <Section title="Estado" style={{ marginTop: wide ? 0 : space.lg }}>
          <View style={styles.chips}>
            {[ProjectStatus.NotStarted, ProjectStatus.InProgress, ProjectStatus.Review].map((s) => (
              <Chip key={s} label={statusName[s]} active={folder.status === s} onPress={() => update({ status: s })} />
            ))}
          </View>
        </Section>
      )}
      {isProject && (
        <Section title="Prazo">
          <View style={styles.chips}>
            <Chip label={folder.deadline ? formatDue(folder.deadline, false) : 'Sem prazo'} icon="flag-outline" active={picking} onPress={() => setPicking(!picking)} />
            {folder.deadline && <Chip label="Tirar" icon="close" onPress={() => update({ deadline: null })} />}
          </View>
          {picking && (
            <Card style={{ marginTop: space.sm, maxWidth: 340 }}>
              <DatePicker value={folder.deadline ? new Date(folder.deadline) : null} onChange={(d) => { update({ deadline: d.toISOString() }); setPicking(false); }} />
            </Card>
          )}
        </Section>
      )}
      {isArea && (
        <Section title="Projetos nesta área" style={{ marginTop: wide ? 0 : space.lg }} right={<IconButton icon="add" label="Novo projeto" size={18} onPress={() => {
          const created = store.addFolder({ name: '', category: ParaCategory.Projects, parent_area_id: folder.id, color_hex: folder.color_hex });
          router.navigate(`/folder/${created.id}?edit=1`);
        }} />}>
          <Card padded={false} style={{ overflow: 'hidden' }}>
            {children.length === 0 ? <Empty icon="layers-outline" title="Sem projetos" /> : children.map((ch) => {
              const cp = progress(folderTasks(ch, store.folders, store.tasks));
              return (
                <Pressable key={ch.id} onPress={() => router.navigate(`/folder/${ch.id}`)} style={[styles.row, { borderBottomColor: c.rowLine }]}>
                  <Dot color={ch.color_hex} />
                  <View style={{ flex: 1, gap: 6 }}>
                    <T variant="row" tone="textRow">{ch.name || 'Sem nome'}</T>
                    <ProgressBar value={cp.ratio} color={ch.color_hex} />
                  </View>
                  <T variant="caption" tone="textMuted">{cp.done}/{cp.total}</T>
                </Pressable>
              );
            })}
          </Card>
        </Section>
      )}
      <Section title="Notas" right={<IconButton icon="create-outline" label="Nova nota" size={18} onPress={() => router.navigate(`/note/${store.addNote({ folder_id: folder.id }).id}`)} />} style={{ marginTop: !isProject && !isArea && wide ? 0 : space.xl }}>
        <Card padded={false} style={{ overflow: 'hidden' }}>
          {notes.length === 0 ? <Empty icon="document-text-outline" title="Sem notas" /> : notes.map((n) => (
            <Pressable key={n.id} onPress={() => router.navigate(`/note/${n.id}`)} style={[styles.row, { borderBottomColor: c.rowLine }]}>
              <Ionicons name="document-text-outline" size={16} color={c.textMuted} />
              <View style={{ flex: 1 }}>
                <T variant="row" tone="textRow" numberOfLines={1}>{noteTitle(n)}</T>
                {noteExcerpt(n) ? <T variant="caption" tone="textMuted" numberOfLines={1}>{noteExcerpt(n)}</T> : null}
              </View>
            </Pressable>
          ))}
        </Card>
      </Section>
    </View>
  );

  return (
    <Screen
      title={folder.name || `Novo ${singular[folder.category].toLowerCase()}`}
      subtitle={`${categoryName[folder.category]} · ${p.total ? `${p.done}/${p.total} feitas · ` : ''}mexido ${relativeAge(lastActivity(folder, all, notes))}`}
      back={wide ? undefined : () => (router.canGoBack() ? router.back() : router.navigate('/browse'))}
      maxWidth={1180}
      actions={
        <>
          <IconButton icon={folder.category === ParaCategory.Archive ? 'arrow-undo-outline' : 'archive-outline'} label={folder.category === ParaCategory.Archive ? 'Tirar do arquivo' : 'Arquivar'} onPress={() => update(folder.category === ParaCategory.Archive ? { category: ParaCategory.Projects, is_archived: false } : { category: ParaCategory.Archive, is_archived: true })} />
          <IconButton icon="create-outline" label="Editar" onPress={() => setEditing(!editing)} />
        </>
      }>
      <View style={{ height: 4, borderRadius: 2, backgroundColor: folder.color_hex, width: 48, marginBottom: space.md }} />
      {editing && <View style={{ marginBottom: space.lg }}>{settings}</View>}
      {all.length > 0 && <ProgressBar value={p.ratio} color={folder.color_hex} />}
      <View style={{ flexDirection: wide ? 'row' : 'column', gap: space.xl, alignItems: 'flex-start', marginTop: space.lg }}>
        <View style={{ flex: wide ? 3 : undefined, width: wide ? undefined : '100%' }}>
          <Section title="Tarefas" right={<T variant="caption" tone="textMuted">{open.length} por fazer</T>} style={{ marginTop: 0 }}>
            <Card padded={false} style={{ overflow: 'hidden' }}>
              <View style={{ padding: space.sm }}>
                <QuickAdd folderId={folder.id} placeholder={`Nova tarefa em ${folder.name || 'esta pasta'}…`} />
              </View>
              {open.length === 0 ? <Empty icon="checkmark-done-outline" title="Nada por fazer" /> : open.map((t) => <TaskRow key={t.id} task={t} showFolder={false} onOpen={(x) => openTask(x.id)} />)}
            </Card>
          </Section>
          {done.length > 0 && (
            <Pressable onPress={() => setShowDone(!showDone)} style={{ marginTop: space.md }}>
              <T variant="label" tone="accentText">{showDone ? 'Esconder' : 'Mostrar'} {done.length} feitas</T>
            </Pressable>
          )}
          {showDone && (
            <Card padded={false} style={{ overflow: 'hidden', marginTop: space.sm }}>
              {done.map((t) => <TaskRow key={t.id} task={t} showFolder={false} onOpen={(x) => openTask(x.id)} />)}
            </Card>
          )}
        </View>
        <View style={{ flex: wide ? 2 : undefined, width: wide ? undefined : '100%' }}>{side}</View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, alignItems: 'center' },
  swatch: { width: 26, height: 26, borderRadius: 13, borderWidth: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 11, paddingHorizontal: space.md, borderBottomWidth: StyleSheet.hairlineWidth },
});
