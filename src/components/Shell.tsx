import { router, usePathname } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Platform, ScrollView, StyleSheet, View, type GestureResponderEvent } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { folderTasks, progress } from '@/lib/folders';
import { isInbox, isToday, listName, listPath, type SystemList } from '@/lib/lists';
import { useListOrder } from '@/lib/prefs';
import { useCompleteProject } from '@/lib/projects';
import { byName, byOrder, live, useStore } from '@/lib/store';
import { useTrash } from '@/lib/useTrash';
import { macShell, webData } from '@/lib/web';
import { ParaCategory, type Folder } from '@/lib/types';
import { elevation, layout, radius, space, tabular } from '@/theme/tokens';
import { timing } from '@/theme/motion';
import { useColors } from '@/theme/theme';
import { Anchored, Button, Icon, Menu, MenuItem, ProgressPie, Separator, Text, Touchable, Wordmark, type IconName } from '@/ui';

import { ContextMenu } from './ContextMenu';
import { FolderGlyph, FolderLook } from './FolderLook';

import { FrameProvider, useFrame, type DropTarget } from './editing';
import { KeyboardShortcuts, SearchPalette, SelectionBar, TaskMenuHost } from './interaction';
import { ReorderItem, useReorder, type DropOut } from './Reorder';
import { TaskEditor } from './tasks';

// ── Abrir uma tarefa e criar uma nova ────────────────────────────────────────

export { useCapture, useOpenTask } from './editing';

export function AppFrame({ children }: { children: ReactNode }) {
  return (
    <FrameProvider>
      {children}
      <TaskEditor />
      <TaskMenuHost />
      <SelectionBar />
      <SearchPalette />
      <KeyboardShortcuts />
    </FrameProvider>
  );
}

/**
 * O botão + do telemóvel, nos ecrãs sem lista onde escrever (Listas, Em breve,
 * Painel): leva à Entrada e cria lá a tarefa, aberta no sítio e a escrever,
 * sem folha a subir; se sair sem título, desaparece.
 */
export function AddButton() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { addTask } = useStore();
  const { open, defaults, selecting } = useFrame();
  // Durante uma seleção, a barra das ações ocupa o fundo; o + sai da frente.
  if (selecting) return null;
  // Na web a saída animada podia ficar presa, e o + continuava por cima do ecrã seguinte.
  return (
    <Animated.View entering={FadeIn.duration(timing.fast.duration)} exiting={Platform.OS === 'web' ? undefined : FadeOut.duration(120)} style={[styles.fab, { bottom: insets.bottom + space[5], backgroundColor: c.accent, ...elevation(3, c) }]}>
      <Touchable
        rounded={radius.full}
        style={styles.fabHit}
        accessibilityLabel="Nova tarefa"
        onPress={() => {
          const task = addTask(defaults);
          if (Platform.OS === 'web' && !task.when_date && !task.folder_id) {
            router.navigate('/inbox');
            open(task.id, { discardIfEmpty: true, inline: true });
          } else open(task.id, { discardIfEmpty: true });
        }}>
        <Icon name="add" size={30} color="onAccent" />
      </Touchable>
    </Animated.View>
  );
}

/**
 * O botão "Nova tarefa" no topo de uma página, no ecrã largo. Cria a tarefa
 * onde a página diz (`useCapture`: hoje, a pasta, a Entrada) e abre-a já a
 * escrever; se sair sem título, desaparece.
 */
export function NewTaskButton() {
  const { addTask } = useStore();
  const { open, defaults } = useFrame();
  return <Button kind="primary" icon="add" title="Nova tarefa" onPress={() => open(addTask(defaults).id, { discardIfEmpty: true })} style={styles.newTask} />;
}

// ── Navegação ───────────────────────────────────────────────────────────────

type Nav = { href: string; label: string; icon: IconName; match: (p: string) => boolean; count?: number; drop?: DropTarget };

/** As listas, pela ordem. Ícones em contorno e todos do mesmo cinzento: distinguem-se pela forma. */
export function useNavGroups(): Nav[][] {
  const { tasks } = useStore();
  const now = new Date();
  const list = (key: SystemList, icon: IconName, extra: Partial<Nav> = {}): Nav => ({
    href: listPath[key],
    label: listName[key],
    icon,
    match: (p) => p === listPath[key],
    ...extra,
  });
  const today = tasks.filter((t) => isToday(t, now));
  return [
    [
      { href: '/dashboard', label: 'Painel', icon: 'grid-outline', match: (p) => p === '/dashboard' },
      list('inbox', 'file-tray-outline', { count: tasks.filter(isInbox).length, drop: 'inbox' }),
    ],
    [
      list('today', 'star-outline', { drop: 'today', count: today.length }),
      list('upcoming', 'calendar-outline', { match: (p) => p === '/upcoming' || p === '/calendar' }),
    ],
    [list('logbook', 'checkmark-done-circle-outline')],
    [
      { href: '/notes', label: 'Notas', icon: 'document-text-outline', match: (p) => p.startsWith('/notes') || p.startsWith('/note/') },
      { href: '/review', label: 'Revisão', icon: 'refresh-outline', match: (p) => p === '/review' },
    ],
  ];
}

/** As pastas pela árvore: projetos soltos, depois cada área com os seus. */
export function useFolderTree() {
  const { folders } = useStore();
  const order = useListOrder();
  // Os projetos concluídos saem daqui: vivem no Registo.
  const all = live(folders)
    .filter((f) => !f.completed_at)
    .sort(order === 'alpha' ? byName : byOrder);
  const areas = all.filter((f) => f.category === ParaCategory.Areas);
  const projects = all.filter((f) => f.category === ParaCategory.Projects);
  return {
    loose: projects.filter((p) => !p.parent_area_id || !areas.some((a) => a.id === p.parent_area_id)),
    areas: areas.map((a) => ({ area: a, projects: projects.filter((p) => p.parent_area_id === a.id) })),
  };
}

/** A marca do PALO: o logótipo "palo", com a pata no lugar do "a", na cor do texto. */
function Brand() {
  return (
    <View style={styles.brand} accessibilityRole="header" accessibilityLabel="PALO">
      <Wordmark height={21} />
    </View>
  );
}

/** "Áreas", "Biblioteca": a etiqueta pequena que abre um grupo da sidebar. */
function SideLabel({ children }: { children: string }) {
  return (
    <Text variant="label" color="textQuaternary" style={styles.sideLabel}>{children}</Text>
  );
}

/** Uma entrada da sidebar: 30 de altura, ícone de 15, azul quando está aberta. */
function SideItem({
  icon,
  label,
  active,
  onPress,
  trailing,
  accessibilityLabel,
}: {
  icon: IconName | ReactNode;
  label: string;
  active?: boolean;
  onPress: (e: GestureResponderEvent) => void;
  trailing?: ReactNode;
  accessibilityLabel?: string;
}) {
  return (
    <Touchable onPress={onPress} selected={active} rounded={radius.sm} style={styles.item} accessibilityRole="link" accessibilityState={{ selected: !!active }} accessibilityLabel={accessibilityLabel ?? label}>
      {typeof icon === 'string' ? <Icon name={icon as IconName} size={15} color={active ? 'accentText' : 'iconSidebar'} /> : icon}
      <Text variant={active ? 'rowStrong' : 'row'} color={active ? 'text' : 'textSidebar'} numberOfLines={1} style={{ flex: 1 }}>{label}</Text>
      {trailing}
    </Touchable>
  );
}

/** Nos ecrãs largos: a sidebar à esquerda e o ecrã à direita. */
export function Sidebar() {
  const c = useColors();
  const path = usePathname();
  const groups = useNavGroups();
  const tree = useFolderTree();
  const { setSearchOpen } = useFrame();
  const manual = useListOrder() === 'manual';
  const move = useMoveProject();
  const loose = useReorderFolders('loose', tree.loose, manual, move);
  const areas = useReorderFolders('area', tree.areas.map((a) => a.area), manual);
  const lifted = [{ backgroundColor: c.sidebar, borderRadius: radius.sm }, elevation(2, c)];

  return (
    <View style={[styles.sidebar, { backgroundColor: c.sidebar, borderRightColor: c.border }]}>
      {/* Na app do Mac, os três botões da janela ficam aqui, à esquerda da marca. */}
      <View style={[styles.sidebarTop, macShell && styles.sidebarTopMac]}>
        <Brand />
      </View>
      {/* A barra lateral rola, mas sem barra de deslocamento à vista. */}
      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.nav} showsVerticalScrollIndicator={false}>
        <SideItem
          icon="search"
          label="Procurar"
          onPress={() => setSearchOpen(true)}
          trailing={Platform.OS === 'web' ? <Text variant="small" color="textQuaternary">⌘K</Text> : undefined}
        />
        {groups.map((group, i) => (
          <View key={i} style={styles.group}>
            {group.map((n) => <NavLink key={n.href} nav={n} active={n.match(path)} />)}
          </View>
        ))}

        {tree.loose.length > 0 && <View {...webData({ loose: '1' })}><SideLabel>Projetos</SideLabel></View>}
        {tree.loose.map((p, i) => (
          <ReorderItem key={p.id} slot={loose(i)} lifted={lifted}>
            {(grip) => grip(<ContextMenu width={290} menu={(close) => <FolderMenu folder={p} close={close} />}><ProjectLink folder={p} active={path === `/folder/${p.id}`} /></ContextMenu>)}
          </ReorderItem>
        ))}

        {tree.areas.length > 0 && <SideLabel>Áreas</SideLabel>}
        {tree.areas.map(({ area, projects }, i) => (
          <ReorderItem key={area.id} slot={areas(i)} style={{ marginBottom: 4 }} lifted={lifted}>
            {(grip) => <AreaBlock area={area} projects={projects} grip={grip} manual={manual} />}
          </ReorderItem>
        ))}

        <SideLabel>Biblioteca</SideLabel>
        <SideItem icon="archive-outline" label="Arquivo" active={path.startsWith('/archive')} onPress={() => router.navigate('/archive')} />
        <SideItem icon="trash-outline" label="Lixo" active={path.startsWith('/trash')} onPress={() => router.navigate('/trash')} />
      </ScrollView>

      <View style={[styles.footer, { borderTopColor: c.border }]}>
        <NewListButton />
        <SideItem icon="settings-outline" label="Definições" active={path.startsWith('/settings')} onPress={() => router.navigate('/settings')} />
      </View>
    </View>
  );
}

/** A ordem à mão de um grupo de pastas da sidebar, guardada no `sort_order`. */
function useReorderFolders(group: string, list: Folder[], enabled: boolean, out?: DropOut) {
  const { updateFolder } = useStore();
  return useReorder(
    group,
    list.map((f) => f.id),
    (ids) => ids.forEach((id, i) => list.find((f) => f.id === id)?.sort_order !== i && updateFolder(id, { sort_order: i })),
    enabled,
    out,
  );
}

/**
 * Um projeto arrastado para fora do seu grupo na sidebar: por cima de outra
 * área, passa para ela (e vai para o fim); por cima dos projetos soltos, sai
 * da área. A área por baixo acende-se enquanto se arrasta.
 */
function useMoveProject(): DropOut {
  const { folders, updateFolder } = useStore();
  const { setDropHover } = useFrame();
  const targetAt = (id: string, x: number, y: number): string | null | undefined => {
    if (x < 0) return undefined;
    const el = document.elementsFromPoint(x, y).find((e) => !e.closest(`[data-reorder$=":${id}"]`));
    const box = el?.closest('[data-reorder^="area:"], [data-reorder^="loose:"], [data-loose]');
    if (!box) return undefined;
    const key = box.getAttribute('data-reorder');
    return key?.startsWith('area:') ? key.slice('area:'.length) : null;
  };
  return {
    over: (id, x, y) => {
      const to = targetAt(id, x, y);
      const from = folders.find((f) => f.id === id)?.parent_area_id ?? null;
      setDropHover(to && to !== from ? `folder:${to}` : null);
    },
    drop: (id, x, y) => {
      setDropHover(null);
      const to = targetAt(id, x, y);
      const project = folders.find((f) => f.id === id);
      if (to === undefined || !project || to === (project.parent_area_id ?? null)) return false;
      const siblings = live(folders).filter((f) => f.category === ParaCategory.Projects && (f.parent_area_id ?? null) === to);
      updateFolder(id, { parent_area_id: to, sort_order: siblings.reduce((m, f) => Math.max(m, f.sort_order), -1) + 1 });
      return true;
    },
  };
}

/** Escolher a área de um projeto: nenhuma, ou uma das áreas. */
export function AreaMenu({ folder, close }: { folder: Folder; close: () => void }) {
  const { folders, updateFolder } = useStore();
  const areas = live(folders).filter((f) => f.category === ParaCategory.Areas && !f.completed_at).sort(byOrder);
  const pick = (parent_area_id: string | null) => {
    updateFolder(folder.id, { parent_area_id });
    close();
  };
  return (
    <Menu>
      <MenuItem icon="remove-circle-outline" label="Nenhuma" checked={!folder.parent_area_id} onPress={() => pick(null)} />
      {areas.map((a) => (
        <MenuItem key={a.id} icon="cube-outline" label={a.name || 'Sem nome'} checked={folder.parent_area_id === a.id} onPress={() => pick(a.id)} />
      ))}
    </Menu>
  );
}

/** Uma área na sidebar: o nome (por onde se arrasta) e os projetos dela, que também se arrastam. */
function AreaBlock({ area, projects, grip, manual }: { area: Folder; projects: Folder[]; grip: (node: ReactNode) => ReactNode; manual: boolean }) {
  const c = useColors();
  const path = usePathname();
  const { dropHover } = useFrame();
  const move = useMoveProject();
  const subs = useReorderFolders(`sub:${area.id}`, projects, manual, move);
  const hovered = dropHover === `folder:${area.id}`;
  const lifted = [{ backgroundColor: c.sidebar, borderRadius: radius.xs }, elevation(2, c)];
  return (
    <>
      {grip(
        <ContextMenu width={290} menu={(close) => <FolderMenu folder={area} close={close} />}>
          <Touchable
            onPress={() => router.navigate(`/folder/${area.id}`)}
            selected={path === `/folder/${area.id}` || hovered}
            rounded={radius.sm}
            style={[styles.area, hovered && { backgroundColor: c.accentSoft }]}
            accessibilityRole="link"
            accessibilityLabel={area.name || 'Sem nome'}
            {...webData({ drop: `folder:${area.id}` })}>
            <View style={styles.areaMark}>
              <FolderGlyph folder={area} size={14} color={area.color_hex || c.accentText} fallback={<View style={[styles.areaDot, { backgroundColor: area.color_hex || c.accentText }]} />} />
            </View>
            <Text variant="rowStrong" numberOfLines={1} style={{ flex: 1 }}>{area.name || 'Sem nome'}</Text>
          </Touchable>
        </ContextMenu>,
      )}
      <View style={styles.subProjects}>
        {projects.map((p, i) => (
          <ReorderItem key={p.id} slot={subs(i)} lifted={lifted}>
            {(subGrip) => subGrip(<ContextMenu width={290} menu={(close) => <FolderMenu folder={p} close={close} />}><SubProjectLink folder={p} active={path === `/folder/${p.id}`} /></ContextMenu>)}
          </ReorderItem>
        ))}
      </View>
    </>
  );
}

/** O menu do clique direito numa área ou num projeto (na sidebar, nos cartões). */
export function FolderMenu({ folder, close }: { folder: Folder; close: () => void }) {
  const store = useStore();
  const [page, setPage] = useState<'menu' | 'look' | 'area'>('menu');
  const { open } = useFrame();
  const trash = useTrash();
  const completeProject = useCompleteProject();
  const isProject = folder.category === ParaCategory.Projects;
  const go = () => router.navigate(`/folder/${folder.id}`);
  if (page === 'area') return <AreaMenu folder={folder} close={close} />;
  if (page === 'look') return <FolderLook folder={folder} onChange={(patch) => store.updateFolder(folder.id, patch)} onDone={close} />;
  return (
    <>
      <Menu>
        <MenuItem icon="open-outline" label="Abrir" onPress={() => { close(); go(); }} />
        <MenuItem icon="happy-outline" label={isProject ? 'Símbolo…' : 'Cor e símbolo…'} onPress={() => setPage('look')} />
        {isProject && <MenuItem icon="cube-outline" label="Mudar de área…" onPress={() => setPage('area')} />}
        <MenuItem icon="add" label="Nova tarefa" onPress={() => {
          close();
          go();
          const task = store.addTask({ folder_id: folder.id });
          setTimeout(() => open(task.id, { discardIfEmpty: true }), 50);
        }} />
      </Menu>
      <Separator />
      <Menu>
        {isProject && <MenuItem icon="checkmark-circle-outline" label="Concluir projeto" onPress={() => { close(); completeProject(folder); }} />}
        <MenuItem icon="archive-outline" label="Arquivar" onPress={() => { close(); store.updateFolder(folder.id, { category: ParaCategory.Archive, is_archived: true }); }} />
      </Menu>
      <Separator />
      <Menu>
        <MenuItem icon="trash-outline" label="Apagar" destructive onPress={() => { close(); trash('folders', folder.id); }} />
      </Menu>
    </>
  );
}

export function NewListButton() {
  return (
    <Anchored
      width={260}
      trigger={(open) => <SideItem icon="add" label="Nova lista" onPress={open} accessibilityLabel="Nova lista" />}>
      {(close) => (
        <Menu>
          <MenuItem icon="ellipse-outline" label="Novo projeto" detail="Tem fim à vista" onPress={() => { close(); router.navigate('/folder/new?category=0'); }} />
          <MenuItem icon="cube-outline" label="Nova área" detail="Contínua" onPress={() => { close(); router.navigate('/folder/new?category=1'); }} />
        </Menu>
      )}
    </Anchored>
  );
}

export function NavLink({ nav, active, large }: { nav: Nav; active: boolean; large?: boolean }) {
  const c = useColors();
  const { dropHover } = useFrame();
  // Uma tarefa arrastada por cima: a lista acende-se para dizer "larga aqui".
  const hovered = !!nav.drop && dropHover === nav.drop;
  const label = [nav.label, nav.count ? `${nav.count}` : null].filter(Boolean).join(', ');
  const counts = (
    <>
      {nav.count ? <Text variant={large ? 'meta' : 'small'} color="textQuaternary" style={tabular}>{nav.count}</Text> : null}
    </>
  );
  if (!large) {
    return (
      <View style={hovered ? { backgroundColor: c.accentSoft, borderRadius: radius.sm } : undefined} {...(nav.drop ? webData({ drop: nav.drop }) : {})}>
        <SideItem icon={nav.icon} label={nav.label} active={active || hovered} onPress={() => router.navigate(nav.href as never)} trailing={counts} accessibilityLabel={label} />
      </View>
    );
  }
  return (
    <Touchable
      onPress={() => router.navigate(nav.href as never)}
      selected={active || hovered}
      style={[styles.link, styles.linkLarge, hovered && { backgroundColor: c.accentSoft }]}
      accessibilityRole="link"
      accessibilityState={{ selected: active }}
      accessibilityLabel={label}
      {...(nav.drop ? webData({ drop: nav.drop }) : {})}>
      <Icon name={nav.icon} size={20} color={active ? 'accentText' : 'textSecondary'} />
      <Text variant="row" style={{ flex: 1, fontSize: 17 }}>{nav.label}</Text>
      {counts}
    </Touchable>
  );
}

/** Um projeto solto (sem área): uma entrada como as outras, com o círculo do progresso. */
export function ProjectLink({ folder, active, large }: { folder: Folder; active: boolean; large?: boolean }) {
  const c = useColors();
  const { folders, tasks } = useStore();
  const p = progress(folderTasks(folder, folders, tasks));
  const open = p.total - p.done;
  const { dropHover } = useFrame();
  const hovered = dropHover === `folder:${folder.id}`;
  const label = `${folder.name || 'Novo projeto'}, ${Math.round(p.ratio * 100)}% feito${open ? `, ${open} por fazer` : ''}`;
  if (!large) {
    return (
      <View style={hovered ? { backgroundColor: c.accentSoft, borderRadius: radius.sm } : undefined} {...webData({ drop: `folder:${folder.id}` })}>
        <SideItem
          icon={<View style={styles.glyph15}><FolderGlyph folder={folder} size={15} color={active ? c.accentText : c.iconSidebar} fallback={<ProgressPie value={p.ratio} color={active ? c.accentText : c.iconSidebar} size={14} />} /></View>}
          label={folder.name || 'Novo projeto'}
          active={active || hovered}
          onPress={() => router.navigate(`/folder/${folder.id}`)}
          trailing={open > 0 ? <Text variant="small" color="textQuaternary" style={tabular}>{open}</Text> : undefined}
          accessibilityLabel={label}
        />
      </View>
    );
  }
  return (
    <Touchable
      onPress={() => router.navigate(`/folder/${folder.id}`)}
      selected={active || hovered}
      style={[styles.link, styles.linkLarge, hovered && { backgroundColor: c.accentSoft }]}
      accessibilityRole="link"
      accessibilityState={{ selected: active }}
      accessibilityLabel={label}
      {...webData({ drop: `folder:${folder.id}` })}>
      <View style={{ width: 20, alignItems: 'center' }}>
        <FolderGlyph folder={folder} size={19} color={active ? c.text : c.textSecondary} fallback={<ProgressPie value={p.ratio} color={active ? c.text : undefined} size={16} />} />
      </View>
      <Text variant="row" numberOfLines={1} style={{ flex: 1, fontSize: 17 }}>{folder.name || 'Novo projeto'}</Text>
      {open > 0 ? <Text variant="meta" color="textTertiary" style={tabular}>{open}</Text> : null}
    </Touchable>
  );
}

/** Um projeto dentro de uma área: só o nome, mais pequeno e recolhido, como no Juice. */
function SubProjectLink({ folder, active }: { folder: Folder; active: boolean }) {
  const c = useColors();
  const { folders, tasks } = useStore();
  const { dropHover } = useFrame();
  const hovered = dropHover === `folder:${folder.id}`;
  const p = progress(folderTasks(folder, folders, tasks));
  return (
    <Touchable
      onPress={() => router.navigate(`/folder/${folder.id}`)}
      selected={active || hovered}
      rounded={radius.xs}
      style={[styles.sub, hovered && { backgroundColor: c.accentSoft }]}
      accessibilityRole="link"
      accessibilityState={{ selected: active }}
      accessibilityLabel={`${folder.name || 'Novo projeto'}, ${Math.round(p.ratio * 100)}% feito`}
      {...webData({ drop: `folder:${folder.id}` })}>
      <View style={styles.subRow}>
        <FolderGlyph folder={folder} size={12} color={active ? c.accentText : c.iconSidebar} />
        <Text variant="row" color={active ? 'text' : 'textSidebar'} numberOfLines={1} style={{ fontSize: 12, flex: 1 }}>{folder.name || 'Novo projeto'}</Text>
      </View>
    </Touchable>
  );
}

const styles = StyleSheet.create({
  // A sidebar do Juice: 224 de largura, um fio à direita, a marca no topo à
  // altura da barra de topo, e as definições num rodapé com um fio por cima.
  sidebar: { width: layout.sidebarWidth, borderRightWidth: 1 },
  sidebarTop: { height: 46, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center' },
  sidebarTopMac: { paddingLeft: 98 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  nav: { paddingTop: 6, paddingBottom: 14, paddingHorizontal: 10, gap: 2 },
  group: { gap: 2, marginTop: 10 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 9, height: 30, paddingHorizontal: 10 },
  sideLabel: { marginTop: 16, marginBottom: 4, paddingHorizontal: 10 },
  area: { flexDirection: 'row', alignItems: 'center', gap: 9, height: 28, paddingHorizontal: 10 },
  areaDot: { width: 7, height: 7, borderRadius: 4 },
  areaMark: { width: 15, alignItems: 'center', marginLeft: -4 },
  glyph15: { width: 15, alignItems: 'center' },
  subRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  subProjects: { paddingLeft: 16, marginTop: 1, gap: 1 },
  sub: { height: 25, paddingHorizontal: 10, justifyContent: 'center' },
  footer: { padding: 10, gap: 2, borderTopWidth: 1 },
  link: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 32, paddingHorizontal: space[2] },
  linkLarge: { minHeight: 46, gap: 14 },
  // Mais baixo e mais justo do que um botão normal: é uma ação no topo, ao lado do título, não o assunto da página.
  newTask: { minHeight: 26, paddingHorizontal: 9, paddingRight: 10, gap: 4 },
  fab: { position: 'absolute', right: space[5], width: 56, height: 56, borderRadius: 28 },
  fabHit: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
