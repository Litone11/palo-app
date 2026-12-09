import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, View, type GestureResponderEvent } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';

import { ContextMenu } from '@/components/ContextMenu';
import { FolderGlyph, FolderLook, Swatches, folderGlyph } from '@/components/FolderLook';
import { useFrame } from '@/components/editing';
import { ReorderItem, useReorder, type ReorderSlot } from '@/components/Reorder';
import { AreaMenu, FolderMenu, NewTaskButton, useCapture } from '@/components/Shell';
import { TaskSection, useSticky } from '@/components/TaskList';
import { formatShortDate, relativeAge } from '@/lib/dates';
import { folderNotes, folderTasks, progress } from '@/lib/folders';
import { byListOrder } from '@/lib/lists';
import { isActiveProject, useCompleteProject } from '@/lib/projects';
import { rememberRecent } from '@/lib/recent';
import { byOrder, live, noteTitle, useStore } from '@/lib/store';
import { ParaCategory, folderColors, type Folder, type Heading, type Note, type Task } from '@/lib/types';
import { useTrash } from '@/lib/useTrash';
import { spring } from '@/theme/motion';
import { elevation, radius, space, tabular } from '@/theme/tokens';
import { useColors } from '@/theme/theme';
import { Anchored, Button, Empty, Field, Icon, IconButton, Menu, MenuItem, Page, ProgressPie, Separator, Text, Touchable, useIsWide, type IconName } from '@/ui';
import { NoteContextMenu } from '@/components/NoteMenu';

const singular: Record<ParaCategory, string> = {
  [ParaCategory.Projects]: 'Projeto',
  [ParaCategory.Areas]: 'Área',
  [ParaCategory.Resources]: 'Recurso',
  [ParaCategory.Archive]: 'Arquivado',
};

/**
 * A página de uma pasta. Área e projeto partilham-na: um projeto tem
 * estado e área, uma área lista os projetos que tem dentro.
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

  // Para os "Recentes" da pesquisa.
  useEffect(() => {
    if (id && id !== 'new') rememberRecent({ kind: 'folder', id });
  }, [id]);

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
  const [menuPage, setMenuPage] = useState<'menu' | 'look' | 'area'>('menu');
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

  // A área leva um ponto da cor dela, que abre as cores; o projeto, o círculo
  // do progresso, que também o conclui.
  // A área leva o símbolo (ou um ponto) na cor dela, que abre a cor e o
  // símbolo. O projeto leva o símbolo, se tiver, que abre os símbolos; senão,
  // o círculo do progresso, que também o conclui.
  const glyph = folderGlyph(folder);
  const look = (trigger: (open: (e: GestureResponderEvent) => void) => ReactNode) => (
    <Anchored width={290} trigger={trigger}>
      {(close) => <FolderLook folder={folder} onChange={update} onDone={close} />}
    </Anchored>
  );
  const icon = isArea ? (
    look((openLook) => (
      <LookButton label="Mudar a cor e o símbolo da área" onPress={openLook}>
        <FolderGlyph folder={folder} size={20} color={folder.color_hex || c.accentText} fallback={<View style={[styles.areaDot, { backgroundColor: folder.color_hex || c.accentText }]} />} />
      </LookButton>
    ))
  ) : completed ? (
    // Concluir faz o círculo dar lugar a um visto, a crescer.
    <Animated.View entering={celebrate ? ZoomIn.springify().damping(spring.snappy.damping).stiffness(spring.snappy.stiffness).mass(spring.snappy.mass) : undefined} style={styles.titleIcon}>
      <Icon name="checkmark-circle" size={26} color="doneCheck" />
    </Animated.View>
  ) : glyph ? (
    look((openLook) => (
      <LookButton label="Mudar o símbolo do projeto" onPress={openLook}>
        <FolderGlyph folder={folder} size={22} color={c.textSecondary} />
      </LookButton>
    ))
  ) : isProject ? (
    <Touchable onPress={() => completeProject(folder)} rounded={14} accessibilityLabel="Concluir projeto" style={styles.titleIcon}>
      <ProgressPie value={p.ratio} size={22} />
    </Touchable>
  ) : archived ? (
    <View style={styles.titleIcon}><ProgressPie value={p.ratio} size={22} /></View>
  ) : (
    <View style={styles.titleIcon}><Icon name="folder-outline" size={22} color="textSecondary" /></View>
  );
  const other = isArea ? ParaCategory.Projects : ParaCategory.Areas;

  return (
    <Page
      title={folder.name}
      width={isArea ? 820 : 760}
      indent={isArea ? 21 : 36}
      editTitle={{ onChange: (name) => update({ name }), placeholder: `Novo ${singular[folder.category].toLowerCase()}`, autoFocus: fresh }}
      icon={icon}
      // Só o título: nem "Área"/"Projeto" nem contagens. Um projeto concluído
      // diz quando, que é o que o distingue dos outros.
      subtitle={completed ? `Projeto concluído a ${formatShortDate(folder.completed_at!)}` : undefined}
      actions={
        <>
          <Anchored width={menuPage === 'look' ? 290 : 240} trigger={(openMenu) => <GhostIcon icon="ellipsis-horizontal" label="Mais" onPress={(e) => { setMenuPage('menu'); openMenu(e); }} />}>
            {(close) => menuPage === 'look' ? (
              <FolderLook folder={folder} onChange={update} onDone={close} />
            ) : menuPage === 'area' ? (
              <AreaMenu folder={folder} close={close} />
            ) : (
              <>
                <Menu>
                  {!archived && <MenuItem icon="happy-outline" label={isArea ? 'Cor e símbolo…' : 'Símbolo…'} onPress={() => setMenuPage('look')} />}
                  {isProject && areas.length > 0 && <MenuItem icon="cube-outline" label="Mudar de área…" detail={area?.name || 'Nenhuma'} onPress={() => setMenuPage('area')} />}
                  <MenuItem icon={other === ParaCategory.Areas ? 'cube-outline' : 'ellipse-outline'} label={`Tornar ${singular[other].toLowerCase()}`} onPress={() => { update({ category: other, ...(other !== ParaCategory.Projects ? { parent_area_id: null } : {}) }); close(); }} />
                  {isProject &&
                    (completed ? (
                      <MenuItem icon="arrow-undo-outline" label="Reabrir projeto" onPress={() => { update({ completed_at: null }); close(); }} />
                    ) : (
                      <MenuItem icon="checkmark-circle-outline" label="Concluir projeto" onPress={() => { close(); completeProject(folder); }} />
                    ))}
                  {!archived && <MenuItem icon="archive-outline" label="Arquivar" onPress={() => { update({ category: ParaCategory.Archive, is_archived: true }); close(); }} />}
                </Menu>
                <Separator />
                <Menu>
                  <MenuItem icon="trash-outline" label="Apagar" destructive onPress={() => { close(); trash('folders', folder.id); router.navigate('/'); }} />
                </Menu>
              </>
            )}
          </Anchored>
          {wide && !archived && <NewTaskButton />}
        </>
      }>
      <View style={{ gap: isArea ? 30 : 26 }}>
        {/* Arquivado ou concluído: o botão para o trazer de volta. */}
        {(completed || archived) && (
          <View style={styles.props}>
            {archived && <Button kind="secondary" title="Tirar do arquivo" icon="arrow-undo-outline" onPress={() => update({ category: ParaCategory.Projects, is_archived: false })} />}
            {completed && <Button kind="secondary" title="Reabrir" icon="arrow-undo-outline" onPress={() => update({ completed_at: null })} />}
          </View>
        )}

        {isArea && (
          <Section
            title="Projetos"
            count={children.length}
            action={
              <SectionAction icon="add" label="Novo projeto" onPress={() => {
                const created = store.addFolder({ name: '', category: ParaCategory.Projects, parent_area_id: folder.id, color_hex: folder.color_hex });
                router.navigate(`/folder/${created.id}`);
              }} />
            }>
            {children.length > 0 ? (
              <View style={{ gap: 12 }}>
                {pairs(children, wide ? 2 : 1).map((row) => (
                  <View key={row.map((r) => r?.id).join()} style={{ flexDirection: 'row', gap: 12 }}>
                    {row.map((ch, i) => (ch ? <ProjectCard key={ch.id} project={ch} /> : <View key={i} style={styles.cardHost} />))}
                  </View>
                ))}
              </View>
            ) : (
              <Text variant="meta" color="textQuaternary" style={[styles.empty, { borderColor: c.border }]}>Sem projetos a correr.</Text>
            )}
            {finishedChildren > 0 && (
              <Pressable onPress={() => router.navigate('/logbook')} accessibilityRole="link" style={styles.logbookLink}>
                <Icon name="checkmark" size={13} color="doneText" />
                <Text variant="meta" color="textQuaternary">{finishedChildren === 1 ? '1 projeto concluído, no Registo' : `${finishedChildren} projetos concluídos, no Registo`}</Text>
              </Pressable>
            )}
          </Section>
        )}

        {/* As tarefas soltas primeiro, depois cada secção com as suas; as feitas, a pedido. */}
        <Section title="Tarefas" count={isArea ? open.length : undefined} action={<SectionAction icon="add" label="Nova secção" onPress={() => store.addHeading(folder.id)} />}>
          <View style={[styles.list, { borderTopColor: c.border }]}>
            {/* Arrastar entre secções muda a tarefa de secção; aqui é "sem secção". */}
            <TaskSection
              tasks={loose}
              context="folder"
              zone={{ id: `${folder.id}:loose`, patch: { folder_id: folder.id, heading_id: null }, empty: headings.length && wide ? 'Sem tarefas fora das secções' : undefined }}
              add={{ folder_id: folder.id, heading_id: null }}
            />
          </View>
          <Headings headings={headings} open={open} />
          {done.length > 0 && (
            <View style={styles.tasksFooter}>
              <SectionAction label={showDone ? 'Esconder feitas' : `Mostrar feitas (${done.length})`} onPress={() => setShowDone(!showDone)} />
            </View>
          )}
          {showDone && (
            <View style={[styles.list, { borderTopColor: c.border, marginTop: space[2] }]}>
              <TaskSection tasks={done} context="folder" />
            </View>
          )}
        </Section>

        <Section
          title="Notas"
          count={isArea ? notes.length : undefined}
          action={<SectionAction icon="add" label="Nova nota" onPress={() => router.navigate(`/note/${store.addNote({ folder_id: folder.id }).id}`)} />}>
          <NotesList notes={notes} withFolder={isArea && wide} />
        </Section>
      </View>
    </Page>
  );
}

const smooth = Platform.OS === 'web' ? ({ transitionProperty: 'background-color, border-color', transitionDuration: '150ms' } as object) : null;
type Hover = { pressed: boolean; hovered?: boolean };


/** Divide uma lista em filas de `n`, a última completa com vazios. */
function pairs<T>(list: T[], n: number): (T | null)[][] {
  const rows: (T | null)[][] = [];
  for (let i = 0; i < list.length; i += n) rows.push(Array.from({ length: n }, (_, j) => list[i + j] ?? null));
  return rows;
}

/** O botão só com ícone, com fundo e contorno, ao lado do botão principal. */
function GhostIcon({ icon, label, onPress }: { icon: IconName; label: string; onPress: (e: GestureResponderEvent) => void }) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={(state) => {
        const on = (state as Hover).hovered || state.pressed;
        return [styles.ghost, smooth, { backgroundColor: on ? c.well : c.surface, borderColor: c.border }];
      }}>
      <Icon name={icon} size={15} color="textSecondary" />
    </Pressable>
  );
}

/** O botão do símbolo ao lado do título: um círculo à volta só com o rato. */
function LookButton({ label, onPress, children }: { label: string; onPress: (e: GestureResponderEvent) => void; children: ReactNode }) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
      style={(state) => [styles.lookButton, smooth, ((state as Hover).hovered || state.pressed) && { backgroundColor: c.well }]}>
      {children}
    </Pressable>
  );
}

/** Uma secção da página: o nome, às vezes quantos tem, e uma ação à direita. */
function Section({ title, count, action, children }: { title: string; count?: number; action?: ReactNode; children: ReactNode }) {
  const wide = useIsWide();
  return (
    <View>
      <View style={styles.sectionHead}>
        {/* No telemóvel, um rótulo pequeno e discreto, como as outras secções. */}
        <Text variant="headline" color={wide ? 'text' : 'textSecondary'} style={wide ? undefined : { fontSize: 13, lineHeight: 18, fontWeight: '500', letterSpacing: 0.2 }} accessibilityRole="header">{title}</Text>
        {count !== undefined && <Text variant="small" color="textQuaternary" style={[tabular, { fontWeight: '500' }]}>{count}</Text>}
        <View style={{ flex: 1 }} />
        {action}
      </View>
      {children}
    </View>
  );
}

function SectionAction({ icon, label, onPress }: { icon?: IconName; label: string; onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={(state) => [styles.sectionAction, smooth, ((state as Hover).hovered || state.pressed) && { backgroundColor: c.hover }]}>
      {(state) => {
        const on = (state as Hover).hovered;
        return (
          <>
            {icon && <Icon name={icon} size={13} color={on ? 'text' : 'textTertiary'} />}
            <Text variant="control" color={on ? 'text' : 'textTertiary'}>{label}</Text>
          </>
        );
      }}
    </Pressable>
  );
}

/**
 * Um projeto dentro da área: o símbolo e o nome, à direita o que falta, e por
 * baixo a barra do progresso. O nome cabe numa linha, para os cartões terem
 * todos a mesma altura.
 */
function ProjectCard({ project }: { project: Folder }) {
  const c = useColors();
  const store = useStore();
  const cp = progress(folderTasks(project, store.folders, store.tasks));
  const left = cp.total - cp.done;
  const pct = Math.round(cp.ratio * 100);
  return (
    <ContextMenu width={290} menu={(close) => <FolderMenu folder={project} close={close} />} style={styles.cardHost}>
    <Pressable
      onPress={() => router.navigate(`/folder/${project.id}`)}
      accessibilityRole="link"
      accessibilityLabel={`${project.name || 'Novo projeto'}, ${pct}% feito`}
      style={(state) => {
        const on = (state as Hover).hovered || state.pressed;
        return [styles.card, smooth, { backgroundColor: on ? c.surface : c.card, borderColor: on ? c.borderHover : c.border }];
      }}>
      <View style={styles.cardTop}>
        {folderGlyph(project) && (
          <View style={styles.cardGlyph}>
            <FolderGlyph folder={project} size={15} color={c.textSecondary} />
          </View>
        )}
        <Text variant="rowStrong" numberOfLines={1} style={{ flex: 1 }}>{project.name || 'Novo projeto'}</Text>
        <Text variant="meta" color="textTertiary" style={tabular}>{left ? `${left} por fazer` : 'Nada por fazer'}</Text>
      </View>
      <View style={styles.progress}>
        <View style={[styles.track, { backgroundColor: c.track }]}>
          <View style={{ width: `${pct}%`, height: '100%', borderRadius: 2, backgroundColor: c.accentText }} />
        </View>
        <Text variant="small" color="textTertiary" style={[tabular, styles.pct]}>{pct}%</Text>
      </View>
    </Pressable>
    </ContextMenu>
  );
}

/** As notas: no projeto, nome e quando; na área, também de que projeto são. */
function NotesList({ notes, withFolder }: { notes: Note[]; withFolder: boolean }) {
  const c = useColors();
  const { folders } = useStore();
  if (notes.length === 0) {
    return <Text variant="meta" color="textQuaternary" style={[styles.empty, { borderColor: c.border, borderBottomColor: c.rowLine }]}>Sem notas.</Text>;
  }
  return (
    <View style={[styles.list, { borderTopColor: c.border }]}>
      {withFolder && (
        <View style={[styles.noteRow, styles.noteHead, { borderBottomColor: c.border }]}>
          <Text variant="small" color="textQuaternary" style={[styles.noteCol, { fontWeight: '500' }]}>Nota</Text>
          <Text variant="small" color="textQuaternary" style={[styles.noteCol, { fontWeight: '500' }]}>Projeto</Text>
          <Text variant="small" color="textQuaternary" style={{ fontWeight: '500' }}>Editada</Text>
        </View>
      )}
      {notes.map((n) => (
        <NoteContextMenu key={n.id} note={n} style={[styles.noteFrame, { borderBottomColor: c.rowLine }]}>
          <Pressable
            onPress={() => router.navigate(`/note/${n.id}`)}
            accessibilityRole="link"
            style={(state) => [styles.noteRow, styles.noteItem, smooth, ((state as Hover).hovered || state.pressed) && { backgroundColor: c.hover }]}>
            <Text variant="body" numberOfLines={1} style={styles.noteCol}>{noteTitle(n)}</Text>
            {withFolder && <Text variant="row" color="textSecondary" numberOfLines={1} style={styles.noteCol}>{folders.find((f) => f.id === n.folder_id)?.name || '—'}</Text>}
            <Text variant="meta" color="textTertiary" style={tabular}>{relativeAge(n.updated_at)}</Text>
          </Pressable>
        </NoteContextMenu>
      ))}
    </View>
  );
}

// O espaço entre duas secções.
const HEADING_GAP = 26;

/**
 * As secções do projeto, por ordem. No computador, cada uma arrasta-se pela
 * pega à esquerda do título e leva as tarefas consigo; as outras abrem-lhe lugar.
 */
function Headings({ headings, open }: { headings: Heading[]; open: Task[] }) {
  const store = useStore();
  const wide = useIsWide();
  const commit = (ids: string[]) => ids.forEach((id, i) => store.updateHeading(id, { sort_order: i }));
  const slot = useReorder('heading', headings.map((h) => h.id), commit, wide);
  // No telemóvel não há pega para arrastar: o menu da secção sobe-a e desce-a.
  const move = (i: number, dir: -1 | 1) => {
    const ids = headings.map((h) => h.id);
    [ids[i], ids[i + dir]] = [ids[i + dir], ids[i]];
    commit(ids);
  };
  return (
    <>
      {headings.map((h, i) => (
        <HeadingBlock
          key={h.id}
          heading={h}
          tasks={open.filter((t) => t.heading_id === h.id)}
          slot={slot(i)}
          move={wide ? undefined : { up: i > 0, down: i < headings.length - 1, by: (dir) => move(i, dir) }}
        />
      ))}
    </>
  );
}

/**
 * Uma secção dentro do projeto: o título edita-se no sítio, o + cria uma
 * tarefa nela, e o menu só tem "Apagar" — as tarefas ficam no projeto, sem secção.
 */
function HeadingBlock({ heading, tasks, slot, move }: { heading: Heading; tasks: Task[]; slot: ReorderSlot; move?: HeadingMove }) {
  const c = useColors();
  const store = useStore();
  const { open } = useFrame();
  const [fresh] = useState(!heading.title);
  const [hover, setHover] = useState(false);

  const addTask = () => {
    const task = store.addTask({ folder_id: heading.folder_id, heading_id: heading.id });
    open(task.id, { discardIfEmpty: true, inline: true });
  };
  const menu = (close: () => void) => <HeadingMenu heading={heading} close={close} addTask={addTask} move={move} />;
  // A cor da secção pinta o título e o fio por baixo dele; sem cor, os neutros de sempre.
  const tone = heading.color_hex;

  return (
    <ReorderItem slot={slot} style={{ marginTop: HEADING_GAP }} lifted={[styles.headingLifted, { backgroundColor: c.bg, ...elevation(3, c) }]}>
      {(grip) => (
        <TaskSection
          tasks={tasks}
          context="folder"
          zone={{ id: heading.id, patch: { folder_id: heading.folder_id, heading_id: heading.id }, empty: 'Arrasta tarefas para aqui' }}
          head={
            // O título vai dentro da secção: largar uma tarefa por cima dele também a põe lá.
            <>
              <ContextMenu width={290} menu={menu}>
                <View style={styles.headingRow} onPointerEnter={() => setHover(true)} onPointerLeave={() => setHover(false)}>
                  {slot.enabled &&
                    grip(
                      <View accessibilityLabel="Arrastar secção" style={[styles.grip, { opacity: hover || slot.dragging ? 1 : 0, cursor: slot.dragging ? 'grabbing' : 'grab' } as object]}>
                        <Icon name="reorder-two-outline" size={15} color="textQuaternary" />
                      </View>,
                    )}
                  <Field
                    bare
                    variant="rowStrong"
                    value={heading.title}
                    onChangeText={(title) => store.updateHeading(heading.id, { title })}
                    placeholder="Nova secção"
                    autoFocus={fresh}
                    style={{ flex: 1, color: tone || c.textSecondary }}
                  />
                  <IconButton icon="add" label="Nova tarefa nesta secção" size={17} color="textTertiary" onPress={addTask} />
                  <Anchored width={290} trigger={(openMenu) => <IconButton icon="ellipsis-horizontal" label="Mais" size={15} color="textTertiary" onPress={openMenu} />}>
                    {menu}
                  </Anchored>
                </View>
              </ContextMenu>
              <View style={[styles.list, tone ? { borderTopColor: tone, borderTopWidth: 1 } : { borderTopColor: c.border }]} />
            </>
          }
        />
      )}
    </ReorderItem>
  );
}

/** O menu de uma secção: nova tarefa, a cor (numa segunda página) e apagar. */
type HeadingMove = { up: boolean; down: boolean; by: (dir: -1 | 1) => void };

function HeadingMenu({ heading, close, addTask, move }: { heading: Heading; close: () => void; addTask: () => void; move?: HeadingMove }) {
  const store = useStore();
  const [page, setPage] = useState<'menu' | 'color'>('menu');
  if (page === 'color') {
    return (
      <View style={{ padding: 6 }}>
        <Text variant="label" color="textQuaternary" style={styles.colorsHead}>Cor da secção</Text>
        <Swatches neutral value={heading.color_hex} onChange={(color_hex) => { store.updateHeading(heading.id, { color_hex }); close(); }} />
      </View>
    );
  }
  return (
    <>
      <Menu>
        <MenuItem icon="add" label="Nova tarefa" onPress={() => { close(); addTask(); }} />
        <MenuItem icon="color-palette-outline" label="Cor…" onPress={() => setPage('color')} />
        {move?.up && <MenuItem icon="arrow-up" label="Subir a secção" onPress={() => { close(); move.by(-1); }} />}
        {move?.down && <MenuItem icon="arrow-down" label="Descer a secção" onPress={() => { close(); move.by(1); }} />}
      </Menu>
      <Separator />
      <Menu>
        <MenuItem icon="trash-outline" label="Apagar secção" destructive onPress={() => { close(); store.deleteHeading(heading.id); }} />
      </Menu>
    </>
  );
}

const styles = StyleSheet.create({
  titleIcon: { width: 28, alignItems: 'center' },
  areaDot: { width: 10, height: 10, borderRadius: 5 },
  // O ponto fica no mesmo sítio; o círculo à volta só aparece com o rato.
  areaDotButton: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', marginLeft: -6, marginRight: -3 },
  colors: { padding: 6 },
  colorsHead: { paddingHorizontal: 6, paddingTop: 4, paddingBottom: 8 },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, paddingHorizontal: 2, paddingBottom: 2 },
  swatch: { width: 34, height: 34, borderRadius: 17, borderWidth: 2, padding: 3 },
  swatchFill: { flex: 1, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  ghost: { width: 26, height: 26, borderRadius: radius.button, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  props: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginLeft: 36, marginTop: -12 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 26, paddingHorizontal: 10, borderRadius: radius.sm, borderWidth: 1 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 },
  sectionAction: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 4, paddingHorizontal: 8, marginRight: -8, borderRadius: radius.xs },
  list: { borderTopWidth: StyleSheet.hairlineWidth },
  tasksFooter: { flexDirection: 'row', marginTop: 12, marginLeft: -8 },
  empty: { paddingVertical: 16, paddingHorizontal: 4, borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth },
  // A mesma largura em todas as filas: sem o minWidth, um nome comprido esticava o
  // cartão dele. O vazio ao lado do último usa este estilo, para medir o mesmo.
  card: { flex: 1, minWidth: 0, paddingVertical: 13, paddingHorizontal: 14, gap: 11, borderRadius: radius.md, borderWidth: 1 },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 9, minHeight: 20 },
  // O símbolo numa caixa fixa: ícone ou emoji, o nome começa sempre no mesmo sítio.
  cardGlyph: { width: 18, height: 18, alignItems: 'center', justifyContent: 'center' },
  progress: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  track: { flex: 1, height: 3, borderRadius: 2, overflow: 'hidden' },
  pct: { minWidth: 28, textAlign: 'right' },
  logbookLink: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 10, paddingVertical: 4, alignSelf: 'flex-start' },
  noteRow: { flexDirection: 'row', alignItems: 'center', gap: space[3], minHeight: 38, paddingVertical: 8, paddingHorizontal: 4, borderBottomWidth: StyleSheet.hairlineWidth },
  noteHead: { minHeight: 0 },
  // A linha de uma nota: o fio por fora, o fundo do hover arredondado por dentro.
  noteFrame: { paddingVertical: 2, borderBottomWidth: StyleSheet.hairlineWidth },
  noteItem: { minHeight: 34, paddingVertical: 6, paddingHorizontal: 8, marginHorizontal: -4, borderRadius: radius.button, borderBottomWidth: 0 },
  noteCol: { flex: 1, minWidth: 0 },
  headingRow: { flexDirection: 'row', alignItems: 'center', minHeight: 28, marginBottom: 6, gap: space[2] },
  lookButton: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', marginLeft: -4, marginRight: -2 },
  cardHost: { flex: 1, flexBasis: 0, minWidth: 0, flexDirection: 'row' },
  // A pega fica na margem, à esquerda do título, para o título não sair do alinhamento.
  grip: { position: 'absolute', left: -26, top: 0, bottom: 0, width: 22, alignItems: 'center', justifyContent: 'center', borderRadius: radius.xs },
  headingLifted: { zIndex: 10, borderRadius: radius.md, marginHorizontal: -12, paddingHorizontal: 12, paddingBottom: 6 },
});
