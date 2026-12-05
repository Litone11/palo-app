import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';

import { DatePicker } from '@/components/DatePicker';
import { useCapture } from '@/components/Shell';
import { TaskSection, useSticky } from '@/components/TaskList';
import { QuickAdd } from '@/components/tasks';
import { formatDue, formatShortDate, relativeAge } from '@/lib/dates';
import { folderNotes, folderTasks, lastActivity, progress } from '@/lib/folders';
import { byListOrder } from '@/lib/lists';
import { isActiveProject, useCompleteProject } from '@/lib/projects';
import { byOrder, live, noteExcerpt, noteTitle, useStore } from '@/lib/store';
import { ParaCategory, ProjectStatus, folderColors, statusName, type Folder, type Heading, type Task } from '@/lib/types';
import { useTrash } from '@/lib/useTrash';
import { spring } from '@/theme/motion';
import { space, tabular } from '@/theme/tokens';
import { useColors } from '@/theme/theme';
import { Anchored, Button, Empty, Field, Icon, IconButton, ListRow, Menu, MenuItem, Page, Pill, ProgressPie, SectionHeader, Separator, Text, Touchable, useIsWide } from '@/ui';

const singular: Record<ParaCategory, string> = {
  [ParaCategory.Projects]: 'Projeto',
  [ParaCategory.Areas]: 'Área',
  [ParaCategory.Resources]: 'Recurso',
  [ParaCategory.Archive]: 'Arquivado',
};

/**
 * A página de uma pasta. Área, projeto e recurso partilham-na: um projeto tem
 * estado e prazo, uma área lista os projetos que tem dentro.
 */
export default function FolderScreen() {
  const { id, category } = useLocalSearchParams<{ id: string; category?: string }>();
  const store = useStore();
  const created = useRef(false);

  // "/folder/new" cria a pasta e passa para a página dela, com o nome a escrever.
  useEffect(() => {
    if (id !== 'new' || created.current) return;
    created.current = true;
    const cat = Number(category ?? 0) as ParaCategory;
    const folder = store.addFolder({ name: '', category: cat, color_hex: folderColors[store.folders.length % folderColors.length] });
    router.replace(`/folder/${folder.id}`);
  }, [id, category, store]);

  const folder = store.folders.find((f) => f.id === id);
  if (!folder) {
    return (
      <Page title="">
        <Empty icon="folder-outline" label={id !== 'new' && store.ready ? 'Esta pasta já não existe' : undefined} />
      </Page>
    );
  }
  return <FolderPage key={folder.id} folder={folder} />;
}

function FolderPage({ folder }: { folder: Folder }) {
  const c = useColors();
  const wide = useIsWide();
  const store = useStore();
  useCapture({ folder_id: folder.id });
  const trash = useTrash();
  const completeFolder = useCompleteProject();
  // O visto cresce quando se conclui aqui; ao abrir um projeto já concluído, já lá está.
  const [celebrate, setCelebrate] = useState(false);
  const completeProject = (f: Folder) => {
    setCelebrate(true);
    completeFolder(f);
  };
  const [showDone, setShowDone] = useState(false);
  const [fresh] = useState(!folder.name);

  const update = (patch: Partial<Folder>) => store.updateFolder(folder.id, patch);
  const isArea = folder.category === ParaCategory.Areas;
  const isProject = folder.category === ParaCategory.Projects;
  const archived = folder.category === ParaCategory.Archive;
  const all = folderTasks(folder, store.folders, store.tasks);
  const own = all.filter((t) => t.folder_id === folder.id);
  const open = useSticky(own.filter((t) => !t.is_completed)).sort(byListOrder);
  const done = own.filter((t) => t.is_completed && !open.includes(t)).sort((a, b) => (b.completed_at ?? '').localeCompare(a.completed_at ?? ''));
  const headings = store.headings.filter((h) => h.folder_id === folder.id).sort((a, b) => a.sort_order - b.sort_order || a.created_at.localeCompare(b.created_at));
  const loose = open.filter((t) => !t.heading_id || !headings.some((h) => h.id === t.heading_id));
  const notes = folderNotes(folder, store.folders, store.notes).sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  const children = live(store.folders).filter((f) => f.parent_area_id === folder.id && isActiveProject(f)).sort(byOrder);
  const finishedChildren = live(store.folders).filter((f) => f.parent_area_id === folder.id && f.completed_at).length;
  const completed = isProject && !!folder.completed_at;
  const areas = live(store.folders).filter((f) => f.category === ParaCategory.Areas && f.id !== folder.id);
  const area = areas.find((a) => a.id === folder.parent_area_id);
  const p = progress(all);

  const icon = isArea ? (
    <View style={styles.titleIcon}><Icon name="cube-outline" size={24} tint={folder.color_hex} /></View>
  ) : completed ? (
    // Concluir faz o círculo dar lugar a um visto, a crescer.
    <Animated.View entering={celebrate ? ZoomIn.springify().damping(spring.snappy.damping).stiffness(spring.snappy.stiffness).mass(spring.snappy.mass) : undefined} style={styles.titleIcon}>
      <Icon name="checkmark-circle" size={26} tint={folder.color_hex} />
    </Animated.View>
  ) : isProject ? (
    <Touchable onPress={() => completeProject(folder)} rounded={14} accessibilityLabel="Concluir projeto" style={styles.titleIcon}>
      <ProgressPie value={p.ratio} color={folder.color_hex} size={22} />
    </Touchable>
  ) : archived ? (
    <View style={styles.titleIcon}><ProgressPie value={p.ratio} color={folder.color_hex} size={22} /></View>
  ) : (
    <View style={styles.titleIcon}><Icon name="bookmark-outline" size={22} tint={folder.color_hex} /></View>
  );

  return (
    <Page
      title={folder.name}
      editTitle={{ onChange: (name) => update({ name }), placeholder: `Novo ${singular[folder.category].toLowerCase()}`, autoFocus: fresh }}
      icon={icon}
      subtitle={
        completed
          ? `Projeto concluído a ${formatShortDate(folder.completed_at!)}`
          : `${singular[folder.category]}${p.total ? `  ·  ${p.done} de ${p.total} feitas` : ''}  ·  mexido ${relativeAge(lastActivity(folder, all, notes))}`
      }
      actions={
        <Anchored width={260} trigger={(open) => <IconButton icon="ellipsis-horizontal" label="Mais" onPress={open} />}>
          {(close) => (
            <>
              <Menu>
                <Text variant="label" color="textTertiary" style={{ paddingHorizontal: 10, paddingTop: 6, paddingBottom: 4 }}>Cor</Text>
                <View style={styles.colors}>
                  {folderColors.map((hex) => (
                    <Touchable key={hex} onPress={() => update({ color_hex: hex })} accessibilityLabel={`Cor ${hex}`} rounded={16} style={styles.swatchHit}>
                      <View style={[styles.swatch, { backgroundColor: hex }]}>
                        {folder.color_hex === hex && <Icon name="checkmark" size={13} color="onAccent" />}
                      </View>
                    </Touchable>
                  ))}
                </View>
              </Menu>
              <Separator />
              <Menu>
                {[ParaCategory.Projects, ParaCategory.Areas, ParaCategory.Resources].map((cat) => (
                  <MenuItem key={cat} label={`Tornar ${singular[cat].toLowerCase()}`} checked={folder.category === cat} onPress={() => { update({ category: cat, ...(cat !== ParaCategory.Projects ? { parent_area_id: null } : {}) }); close(); }} />
                ))}
              </Menu>
              <Separator />
              {isProject && (
                <>
                  <Menu>
                    {completed ? (
                      <MenuItem icon="arrow-undo-outline" label="Reabrir projeto" onPress={() => { update({ completed_at: null }); close(); }} />
                    ) : (
                      <MenuItem icon="checkmark-circle-outline" label="Concluir projeto" onPress={() => { close(); completeProject(folder); }} />
                    )}
                  </Menu>
                  <Separator />
                </>
              )}
              <Menu>
                {!archived && <MenuItem icon="archive-outline" label="Arquivar" onPress={() => { update({ category: ParaCategory.Archive, is_archived: true }); close(); }} />}
                <MenuItem icon="trash-outline" label="Apagar" destructive onPress={() => { close(); trash('folders', folder.id); router.navigate('/'); }} />
              </Menu>
            </>
          )}
        </Anchored>
      }>
      <View style={styles.pills}>
        {isProject && (
          <Anchored width={220} trigger={(open) => <Pill icon="ellipse-outline" label={statusName[folder.status]} onPress={open} />}>
            {(close) => (
              <Menu>
                {[ProjectStatus.NotStarted, ProjectStatus.InProgress, ProjectStatus.Review].map((st) => (
                  <MenuItem key={st} label={statusName[st]} checked={folder.status === st} onPress={() => { update({ status: st }); close(); }} />
                ))}
              </Menu>
            )}
          </Anchored>
        )}
        {isProject && (
          <Anchored width={300} trigger={(open) => <Pill icon="flag-outline" label={folder.deadline ? `Prazo ${formatDue(folder.deadline, false)}` : 'Prazo'} color={folder.deadline ? 'text' : 'textSecondary'} onPress={open} />}>
            {(close) => (
              <>
                <View style={{ padding: space[3] }}>
                  <DatePicker value={folder.deadline ? new Date(folder.deadline) : null} onChange={(d) => { update({ deadline: d.toISOString() }); close(); }} />
                </View>
                {folder.deadline && (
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
        )}
        {isProject && areas.length > 0 && (
          <Anchored width={260} trigger={(open) => <Pill icon={area ? undefined : 'cube-outline'} tint={area?.color_hex} label={area?.name ?? 'Área'} onPress={open} />}>
            {(close) => (
              <Menu>
                <MenuItem icon="remove-circle-outline" label="Nenhuma" checked={!folder.parent_area_id} onPress={() => { update({ parent_area_id: null }); close(); }} />
                {areas.map((a) => (
                  <MenuItem key={a.id} tint={a.color_hex} label={a.name || 'Sem nome'} checked={folder.parent_area_id === a.id} onPress={() => { update({ parent_area_id: a.id }); close(); }} />
                ))}
              </Menu>
            )}
          </Anchored>
        )}
        {archived && <Button title="Tirar do arquivo" icon="arrow-undo-outline" onPress={() => update({ category: ParaCategory.Projects, is_archived: false })} />}
        {completed && <Button title="Reabrir" icon="arrow-undo-outline" onPress={() => update({ completed_at: null })} />}
      </View>

      {/* As notas do projeto: o que ele é, sem caixa à volta. */}
      <Field
        bare
        multiline
        value={folder.notes}
        onChangeText={(notes) => update({ notes })}
        placeholder="Notas"
        style={[styles.notes, { color: c.textSecondary }]}
      />

      {isArea && (
        <>
          <SectionHeader title="Projetos" trailing={<IconButton icon="add" label="Novo projeto" size={17} color="textTertiary" onPress={() => {
            const created = store.addFolder({ name: '', category: ParaCategory.Projects, parent_area_id: folder.id, color_hex: folder.color_hex });
            router.navigate(`/folder/${created.id}`);
          }} />} />
          {children.map((ch) => {
            const cp = progress(folderTasks(ch, store.folders, store.tasks));
            const left = cp.total - cp.done;
            return (
              <ListRow
                key={ch.id}
                leading={<ProgressPie value={cp.ratio} color={ch.color_hex} size={16} />}
                title={ch.name || 'Novo projeto'}
                detail={statusName[ch.status]}
                trailing={
                  <View style={styles.childMeta}>
                    {ch.deadline && (
                      <View style={styles.childDeadline}>
                        <Icon name="flag-outline" size={12} color="textTertiary" />
                        <Text variant="meta" color="textTertiary" style={tabular}>{formatDue(ch.deadline, false)}</Text>
                      </View>
                    )}
                    {left > 0 && <Text variant="meta" color="textTertiary" style={tabular}>{left}</Text>}
                  </View>
                }
                onPress={() => router.navigate(`/folder/${ch.id}`)}
              />
            );
          })}
          {children.length === 0 && <Text variant="meta" color="textTertiary" style={{ padding: space[2] }}>Sem projetos a correr.</Text>}
          {finishedChildren > 0 && (
            <Text variant="meta" color="textTertiary" style={{ paddingHorizontal: space[2], paddingTop: space[1] }}>
              {finishedChildren === 1 ? '1 projeto concluído, no Registo' : `${finishedChildren} projetos concluídos, no Registo`}
            </Text>
          )}
        </>
      )}

      {/* As tarefas soltas primeiro, depois cada secção com as suas. */}
      <TaskSection title={isArea ? 'Tarefas' : undefined} tasks={loose} context="folder">
        {wide && <QuickAdd defaults={{ folder_id: folder.id }} />}
      </TaskSection>
      {!isArea && <View style={{ height: space[2] }} />}
      {headings.map((h) => (
        <HeadingBlock key={h.id} heading={h} tasks={open.filter((t) => t.heading_id === h.id)} />
      ))}
      <View style={styles.footerActions}>
        <Button title="Nova secção" icon="add" onPress={() => store.addHeading(folder.id)} />
        {done.length > 0 && (
          <Button title={showDone ? 'Esconder as feitas' : `Mostrar ${done.length} feita${done.length > 1 ? 's' : ''}`} onPress={() => setShowDone(!showDone)} />
        )}
      </View>
      {showDone && <TaskSection tasks={done} context="folder" />}

      <SectionHeader
        title="Notas"
        trailing={<IconButton icon="create-outline" label="Nova nota" size={17} color="textTertiary" onPress={() => router.navigate(`/note/${store.addNote({ folder_id: folder.id }).id}`)} />}
      />
      {notes.map((n) => (
        <ListRow key={n.id} leading={<Icon name="document-text-outline" size={17} color="textTertiary" />} title={noteTitle(n)} detail={noteExcerpt(n) || undefined} onPress={() => router.navigate(`/note/${n.id}`)} />
      ))}
      {notes.length === 0 && <Text variant="meta" color="textTertiary" style={{ padding: space[2] }}>Sem notas.</Text>}

    </Page>
  );
}

/**
 * Uma secção dentro do projeto: o título edita-se no sítio, e o menu dela
 * só tem "Apagar" — as tarefas ficam no projeto, sem secção.
 */
function HeadingBlock({ heading, tasks }: { heading: Heading; tasks: Task[] }) {
  const wide = useIsWide();
  const store = useStore();
  const [fresh] = useState(!heading.title);
  return (
    <View style={{ marginTop: space[8] }}>
      <View style={styles.headingRow}>
        <Field
          bare
          variant="headline"
          value={heading.title}
          onChangeText={(title) => store.updateHeading(heading.id, { title })}
          placeholder="Nova secção"
          autoFocus={fresh}
          style={{ flex: 1 }}
        />
        <Anchored width={220} trigger={(open) => <IconButton icon="ellipsis-horizontal" label="Mais" size={17} color="textTertiary" onPress={open} />}>
          {(close) => (
            <Menu>
              <MenuItem icon="trash-outline" label="Apagar secção" destructive onPress={() => { close(); store.deleteHeading(heading.id); }} />
            </Menu>
          )}
        </Anchored>
      </View>
      <Separator />
      <TaskSection tasks={tasks} context="folder">
        {wide && <QuickAdd defaults={{ folder_id: heading.folder_id, heading_id: heading.id }} />}
      </TaskSection>
    </View>
  );
}

const styles = StyleSheet.create({
  notes: { marginTop: space[3], marginLeft: 36, minHeight: 24 },
  childMeta: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  childDeadline: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  headingRow: { flexDirection: 'row', alignItems: 'center', minHeight: 28, paddingBottom: space[1], gap: space[2] },
  footerActions: { flexDirection: 'row', flexWrap: 'wrap', gap: space[1], marginTop: space[4], marginLeft: -space[2] },
  titleIcon: { width: 28, alignItems: 'center' },
  pills: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 2, marginLeft: 36 - space[2] },
  colors: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 4, paddingBottom: 4 },
  swatchHit: { padding: 5 },
  swatch: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
});
