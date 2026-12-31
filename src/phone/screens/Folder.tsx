import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { closeProject } from '@/lib/closeProject';
import { areaOf } from '@/lib/folders';
import { rememberRecent } from '@/lib/recent';
import { byOrder, live, useStore } from '@/lib/store';
import type { Folder as FolderRow, Note, Task } from '@/lib/types';

import { useCard, usePlace, type PlaceMore } from '../cardState';
import { ColorHead } from '../ColorHead';
import type { Draft } from '../draft';
import { ChooseArea, FolderForm, isArea, nameOf } from '../folders';
import { goBack } from '../Header';
import { Words } from '../kit';
import { C, toneOf } from '../look';
import { NAV_SPACE } from '../NavBar';
import { NoteCard } from '../NoteCard';
import { ProjectCard, Segments } from '../ProjectCard';
import { byDay, Dashed, shortDayOf, useTaskRows } from '../rows';
import { SheetItem, SheetTitle, useSheet } from '../Sheet';
import { useSay } from '../toast';

const more: PlaceMore = { byPlace: true };
const plain = { plain: true };
type Row = { key: string; title?: string; project?: FolderRow; task?: Task; note?: Note; add?: boolean };

/** Um projeto ou uma área: a cor, quanto está feito e as tarefas por data. */
export default function Folder() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { folders, ready } = useStore();
  const folder = folders.find((f) => f.id === id && !f.deleted_at);
  useEffect(() => {
    if (id) rememberRecent({ kind: 'folder', id });
  }, [id]);
  if (folder) return <Page folder={folder} />;
  return (
    <View style={{ flex: 1 }}>
      <ColorHead tone={toneOf(null)} home="/lists" label="Voltar" bottom={16}>{null}</ColorHead>
      {ready ? <Words color={C.sec} style={{ padding: 24 }}>Esta lista já não existe.</Words> : <ActivityIndicator color={C.sec} style={{ marginTop: 48 }} />}
    </View>
  );
}

function Page({ folder }: { folder: FolderRow }) {
  const { tasks, folders, notes, headings } = useStore();
  const { start } = useCard();
  const row = useTaskRows();
  const insets = useSafeAreaInsets();
  const sheet = useSheet();
  const { id } = folder;
  const tone = toneOf(folder);
  const where = useMemo(() => ({ folder: id }), [id]);
  usePlace(where, useCallback((d: Draft) => d.folder === id, [id]), more);

  const mine = useMemo(() => tasks.filter((t) => !t.deleted_at && t.folder_id === id).sort(byDay), [tasks, id]);
  const byId = useMemo(() => new Map(live(tasks).map((t) => [t.id, t])), [tasks]);
  const done = mine.filter((t) => t.is_completed);
  const left = mine.filter((t) => !t.is_completed);
  const projects = isArea(folder) ? live(folders).filter((f) => f.parent_area_id === id && !isArea(f) && !f.completed_at && !f.is_archived).sort(byOrder) : [];
  const written = live(notes).filter((n) => n.folder_id === id).sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  const area = isArea(folder) ? null : areaOf(id, folders);

  // As secções do computador também se veem aqui: primeiro as tarefas soltas, depois cada secção com as dela.
  const sections = headings.filter((h) => h.folder_id === id).sort((a, b) => a.sort_order - b.sort_order).map((h) => ({ h, items: left.filter((t) => t.heading_id === h.id) })).filter((s) => s.items.length);
  const inSection = new Set(sections.flatMap((s) => s.items.map((t) => t.id)));
  const asRow = (task: Task): Row => ({ key: task.id, task });
  const rows: Row[] = [
    ...projects.map((project) => ({ key: project.id, project })),
    ...(projects.length && mine.length ? [{ key: 'tarefas', title: 'Tarefas' }] : []),
    ...left.filter((t) => !inSection.has(t.id)).map(asRow),
    ...sections.flatMap(({ h, items }) => [{ key: h.id, title: h.title || 'Sem nome' }, ...items.map(asRow)]),
    ...(mine.length ? [] : [{ key: 'nova', add: true }]),
    ...done.map(asRow),
    ...(written.length ? [{ key: 'notas', title: 'Notas' }, ...written.map((note) => ({ key: note.id, note }))] : []),
  ];

  const render = ({ item }: { item: Row }) => {
    if (item.title) return <Words accessibilityRole="header" weight="display" size={19} line={24} style={styles.section}>{item.title}</Words>;
    if (item.project) return <ProjectCard folder={item.project} tasks={tasks.filter((t) => !t.deleted_at && t.folder_id === item.key)} />;
    if (item.note) return <NoteCard note={item.note} folder={folder} taskOf={(x) => byId.get(x)} />;
    if (item.add) return <Dashed title={isArea(folder) ? 'Nova tarefa nesta área' : 'Nova tarefa neste projeto'} onPress={() => start()} />;
    return row(item.task!, shortDayOf(item.task!), plain);
  };

  return (
    <View style={{ flex: 1 }}>
      <ColorHead tone={tone} home="/lists" label="Voltar às listas" bottom={20} onMore={() => sheet((close) => <Options id={id} close={close} />)}>
        <Words accessibilityRole="header" weight="display" size={32} line={37} style={styles.name}>{nameOf(folder)}</Words>
        <View style={styles.facts}>
          <Words size={14} line={19} weight="medium" color={tone.soft} numberOfLines={1} style={{ flex: 1 }}>{isArea(folder) ? 'Área' : (area?.name ?? 'Projeto')}</Words>
          {mine.length > 0 && <Words size={14} line={19} color={tone.soft}>{`${done.length} de ${mine.length} feitas`}</Words>}
        </View>
        {mine.length > 0 && <View style={{ paddingHorizontal: 24, paddingTop: 2 }}><Segments done={done.length} total={mine.length} tone={tone} /></View>}
      </ColorHead>
      <FlatList
        data={rows}
        keyExtractor={(r) => r.key}
        renderItem={render}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={folder.notes ? <Words line={21} color={C.sec} style={{ paddingHorizontal: 8, paddingBottom: 8 }}>{folder.notes}</Words> : undefined}
        contentContainerStyle={[styles.list, { paddingBottom: NAV_SPACE + insets.bottom }]}
      />
    </View>
  );
}

function Options({ id, close }: { id: string; close: () => void }) {
  const store = useStore();
  const sheet = useSheet();
  const say = useSay();
  const folder = store.folders.find((f) => f.id === id);
  if (!folder) return null;
  const project = !isArea(folder);
  return (
    <>
      <SheetTitle>{nameOf(folder)}</SheetTitle>
      <SheetItem icon="pencil" title="Nome e cor" onPress={() => sheet((shut) => <FolderForm folder={folder} onDone={shut} />)} />
      {project ? (
        <SheetItem icon="grid" title="Mudar de área" detail={areaOf(id, store.folders)?.name} onPress={() => sheet((shut) => <ChooseArea folder={folder} onDone={shut} />)} />
      ) : (
        <SheetItem icon="newFolder" title="Novo projeto nesta área" onPress={() => sheet((shut) => <FolderForm inArea={id} onDone={shut} />)} />
      )}
      <SheetItem
        icon="note"
        title="Nova nota"
        onPress={() => {
          close();
          router.push(`/note/${store.addNote({ folder_id: id }).id}?fresh=1`);
        }}
      />
      {project && (folder.completed_at ? (
        <SheetItem icon="repeat" title="Reabrir o projeto" onPress={() => { store.updateFolder(id, { completed_at: null }); close(); }} />
      ) : (
        <SheetItem
          icon="check"
          title="Concluir o projeto"
          onPress={() => {
            close();
            say('Projeto concluído', closeProject(store, folder));
            goBack('/lists');
          }}
        />
      ))}
      <SheetItem
        danger
        icon="trash"
        title={project ? 'Apagar o projeto' : 'Apagar a área'}
        onPress={() => {
          close();
          store.trash('folders', id);
          say(project ? 'Projeto apagado' : 'Área apagada', () => store.restore('folders', id));
          goBack('/lists');
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  name: { paddingHorizontal: 24, paddingTop: 14, letterSpacing: -0.8 },
  facts: { flexDirection: 'row', gap: 12, paddingHorizontal: 24, paddingTop: 8 },
  list: { padding: 16, gap: 6 },
  section: { paddingHorizontal: 8, paddingTop: 12, paddingBottom: 2 },
});
