import { router, usePathname } from 'expo-router';
import type { ReactNode } from 'react';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { folderTasks, progress } from '@/lib/folders';
import { isInbox, isOverdue, isToday, listName, listPath, type SystemList } from '@/lib/lists';
import { byOrder, live, useStore } from '@/lib/store';
import { webData } from '@/lib/web';
import { ParaCategory, type Folder } from '@/lib/types';
import { elevation, layout, radius, space, tabular } from '@/theme/tokens';
import { timing } from '@/theme/motion';
import { useColors } from '@/theme/theme';
import { Anchored, Icon, IconButton, Menu, MenuItem, ProgressPie, Text, Touchable, type IconName } from '@/ui';

import { FrameProvider, useFrame, type DropTarget } from './editing';
import { KeyboardShortcuts, SearchPalette, SelectionBar, TaskMenuHost } from './interaction';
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
 * O botão + do telemóvel. Cria a tarefa onde se está e abre-a já a escrever;
 * se sair sem título, desaparece.
 */
export function AddButton() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { addTask } = useStore();
  const { open, defaults, selecting } = useFrame();
  // Durante uma seleção, a barra das ações ocupa o fundo; o + sai da frente.
  if (selecting) return null;
  return (
    <Animated.View entering={FadeIn.duration(timing.fast.duration)} exiting={FadeOut.duration(120)} style={[styles.fab, { bottom: insets.bottom + space[5], backgroundColor: c.accent, ...elevation(3, c) }]}>
      <Touchable
        rounded={radius.full}
        style={styles.fabHit}
        accessibilityLabel="Nova tarefa"
        onPress={() => {
          const task = addTask(defaults);
          open(task.id, { discardIfEmpty: true });
        }}>
        <Icon name="add" size={30} color="onAccent" />
      </Touchable>
    </Animated.View>
  );
}

// ── Navegação ───────────────────────────────────────────────────────────────

type Nav = { href: string; label: string; icon: IconName; tint: string; match: (p: string) => boolean; count?: number; alert?: number; drop?: DropTarget };

/** As listas, pela ordem e com as cores que as distinguem de relance. */
export function useNavGroups(): Nav[][] {
  const c = useColors();
  const { tasks } = useStore();
  const now = new Date();
  const list = (key: SystemList, icon: IconName, tint: string, extra: Partial<Nav> = {}): Nav => ({
    href: listPath[key],
    label: listName[key],
    icon,
    tint,
    match: (p) => p === listPath[key],
    ...extra,
  });
  const today = tasks.filter((t) => isToday(t, now));
  return [
    [list('inbox', 'file-tray', c.accent, { count: tasks.filter(isInbox).length, drop: 'inbox' })],
    [
      list('today', 'star', c.today, { drop: 'today', count: today.length, alert: today.filter((t) => isOverdue(t, now) || (t.deadline && new Date(t.deadline) <= now)).length }),
      list('upcoming', 'calendar', c.danger, { match: (p) => p === '/upcoming' || p === '/calendar' }),
      list('anytime', 'layers', c.success),
      list('someday', 'archive', c.warning, { drop: 'someday' }),
    ],
    [list('logbook', 'checkmark-done-circle', c.success)],
    [
      { href: '/notes', label: 'Notas', icon: 'document-text', tint: c.evening, match: (p) => p.startsWith('/notes') || p.startsWith('/note/') },
      { href: '/review', label: 'Revisão', icon: 'grid', tint: c.accent, match: (p) => p === '/review' },
    ],
  ];
}

/** As pastas pela árvore: projetos soltos, depois cada área com os seus. */
export function useFolderTree() {
  const { folders } = useStore();
  // Os projetos concluídos saem daqui: vivem no Registo.
  const all = live(folders).filter((f) => !f.completed_at).sort(byOrder);
  const areas = all.filter((f) => f.category === ParaCategory.Areas);
  const projects = all.filter((f) => f.category === ParaCategory.Projects);
  return {
    loose: projects.filter((p) => !p.parent_area_id || !areas.some((a) => a.id === p.parent_area_id)),
    areas: areas.map((a) => ({ area: a, projects: projects.filter((p) => p.parent_area_id === a.id) })),
    resources: all.filter((f) => f.category === ParaCategory.Resources),
  };
}

/** Nos ecrãs largos: a sidebar à esquerda e o ecrã à direita. */
export function Sidebar() {
  const c = useColors();
  const path = usePathname();
  const groups = useNavGroups();
  const tree = useFolderTree();
  const { dropHover, setSearchOpen } = useFrame();

  return (
    <View style={[styles.sidebar, { backgroundColor: c.sidebar }]}>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingTop: space[6], paddingBottom: space[6], paddingHorizontal: space[3] }}>
        <Touchable onPress={() => setSearchOpen(true)} style={[styles.link, { marginBottom: space[4] }]} accessibilityLabel="Procurar">
          <Icon name="search" size={16} color="textTertiary" />
          <Text variant="row" color="textTertiary" style={{ flex: 1 }}>Procurar</Text>
          {Platform.OS === 'web' && <Text variant="meta" color="textQuaternary">⌘K</Text>}
        </Touchable>
        {groups.map((group, i) => (
          <View key={i} style={{ marginBottom: space[4] }}>
            {group.map((n) => <NavLink key={n.href} nav={n} active={n.match(path)} />)}
          </View>
        ))}

        {tree.loose.map((p) => <ProjectLink key={p.id} folder={p} active={path === `/folder/${p.id}`} />)}
        {tree.areas.map(({ area, projects }) => (
          <View key={area.id} style={{ marginTop: space[4] }}>
            <Touchable
              onPress={() => router.navigate(`/folder/${area.id}`)}
              selected={path === `/folder/${area.id}` || dropHover === `folder:${area.id}`}
              style={[styles.link, dropHover === `folder:${area.id}` && { backgroundColor: c.accentSoft }]}
              {...webData({ drop: `folder:${area.id}` })}>
              <Icon name="cube-outline" size={17} tint={area.color_hex} />
              <Text variant="rowStrong" numberOfLines={1} style={{ flex: 1 }}>{area.name || 'Sem nome'}</Text>
            </Touchable>
            {projects.map((p) => <ProjectLink key={p.id} folder={p} active={path === `/folder/${p.id}`} />)}
          </View>
        ))}
        {tree.resources.length > 0 && (
          <View style={{ marginTop: space[4] }}>
            <Text variant="label" color="textTertiary" style={{ paddingHorizontal: space[2], marginBottom: space[1] }}>Recursos</Text>
            {tree.resources.map((r) => (
              <Touchable key={r.id} onPress={() => router.navigate(`/folder/${r.id}`)} selected={path === `/folder/${r.id}`} style={styles.link}>
                <Icon name="bookmark-outline" size={16} tint={r.color_hex} />
                <Text variant="row" numberOfLines={1} style={{ flex: 1 }}>{r.name || 'Sem nome'}</Text>
              </Touchable>
            ))}
          </View>
        )}
      </ScrollView>

      <View style={styles.footer}>
        <View style={{ flex: 1 }}>
          <NewListButton />
        </View>
        <IconButton icon="archive-outline" label="Arquivo" color={path.startsWith('/archive') ? 'accentText' : 'textTertiary'} onPress={() => router.navigate('/archive')} />
        <IconButton icon="trash-outline" label="Lixo" color={path.startsWith('/trash') ? 'accentText' : 'textTertiary'} onPress={() => router.navigate('/trash')} />
        <IconButton icon="settings-outline" label="Definições" color={path.startsWith('/settings') ? 'accentText' : 'textTertiary'} onPress={() => router.navigate('/settings')} />
      </View>
    </View>
  );
}

export function NewListButton() {
  return (
    <Anchored
      width={260}
      trigger={(open) => (
        <Touchable onPress={open} style={[styles.link, { paddingRight: space[3], alignSelf: 'flex-start' }]} accessibilityLabel="Nova lista">
          <Icon name="add" size={18} color="textSecondary" />
          <Text variant="row" color="textSecondary">Nova lista</Text>
        </Touchable>
      )}>
      {(close) => (
        <Menu>
          <MenuItem icon="ellipse-outline" label="Novo projeto" detail="Tem fim à vista" onPress={() => { close(); router.navigate('/folder/new?category=0'); }} />
          <MenuItem icon="cube-outline" label="Nova área" detail="Contínua" onPress={() => { close(); router.navigate('/folder/new?category=1'); }} />
          <MenuItem icon="bookmark-outline" label="Novo recurso" detail="Consulta" onPress={() => { close(); router.navigate('/folder/new?category=2'); }} />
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
  return (
    <Touchable
      onPress={() => router.navigate(nav.href as never)}
      selected={active || hovered}
      style={[styles.link, large && styles.linkLarge, hovered && { backgroundColor: c.accentSoft }]}
      accessibilityRole="link"
      accessibilityState={{ selected: active }}
      accessibilityLabel={[nav.label, nav.alert ? `${nav.alert} com prazo ultrapassado` : null, nav.count ? `${nav.count}` : null].filter(Boolean).join(', ')}
      {...(nav.drop ? webData({ drop: nav.drop }) : {})}>
      <Icon name={nav.icon} size={large ? 20 : 17} tint={nav.tint} />
      <Text variant="row" style={[{ flex: 1 }, large && { fontSize: 17 }]}>{nav.label}</Text>
      {nav.alert ? (
        <View style={[styles.badge, { backgroundColor: c.dangerFill }]}>
          <Text variant="meta" color="onAccent" style={[tabular, { fontSize: 11, fontWeight: '600' }]}>{nav.alert}</Text>
        </View>
      ) : null}
      {nav.count ? <Text variant="meta" color="textTertiary" style={tabular}>{nav.count}</Text> : null}
    </Touchable>
  );
}

export function ProjectLink({ folder, active, large }: { folder: Folder; active: boolean; large?: boolean }) {
  const c = useColors();
  const { folders, tasks } = useStore();
  const p = progress(folderTasks(folder, folders, tasks));
  const open = p.total - p.done;
  const { dropHover } = useFrame();
  const hovered = dropHover === `folder:${folder.id}`;
  return (
    <Touchable
      onPress={() => router.navigate(`/folder/${folder.id}`)}
      selected={active || hovered}
      style={[styles.link, large && styles.linkLarge, hovered && { backgroundColor: c.accentSoft }]}
      accessibilityRole="link"
      accessibilityState={{ selected: active }}
      accessibilityLabel={`${folder.name || 'Novo projeto'}, ${Math.round(p.ratio * 100)}% feito${open ? `, ${open} por fazer` : ''}`}
      {...webData({ drop: `folder:${folder.id}` })}>
      <View style={{ width: large ? 20 : 17, alignItems: 'center' }}>
        <ProgressPie value={p.ratio} color={folder.color_hex} size={large ? 16 : 14} />
      </View>
      <Text variant="row" numberOfLines={1} style={[{ flex: 1 }, large && { fontSize: 17 }]}>{folder.name || 'Novo projeto'}</Text>
      {open > 0 ? <Text variant="meta" color="textTertiary" style={tabular}>{open}</Text> : null}
    </Touchable>
  );
}

const styles = StyleSheet.create({
  sidebar: { width: layout.sidebarWidth },
  link: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 32, paddingHorizontal: space[2] },
  linkLarge: { minHeight: 46, gap: 14 },
  footer: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: space[3], paddingVertical: space[2] },
  badge: { minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 5, alignItems: 'center', justifyContent: 'center' },
  fab: { position: 'absolute', right: space[5], width: 56, height: 56, borderRadius: 28 },
  fabHit: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
