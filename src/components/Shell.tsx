import { router, usePathname } from 'expo-router';
import type { ReactNode } from 'react';
import { Platform, ScrollView, StyleSheet, View, type GestureResponderEvent } from 'react-native';
import Svg, { Circle, Rect } from 'react-native-svg';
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
import { Anchored, Icon, Menu, MenuItem, ProgressPie, Text, Touchable, type IconName } from '@/ui';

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

type Nav = { href: string; label: string; icon: IconName; match: (p: string) => boolean; count?: number; alert?: number; drop?: DropTarget };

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
      list('today', 'star-outline', { drop: 'today', count: today.length, alert: today.filter((t) => isOverdue(t, now) || (t.deadline && new Date(t.deadline) <= now)).length }),
      list('upcoming', 'calendar-outline', { match: (p) => p === '/upcoming' || p === '/calendar' }),
      list('anytime', 'layers-outline'),
      list('someday', 'archive-outline', { drop: 'someday' }),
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
  // Os projetos concluídos saem daqui: vivem no Registo.
  const all = live(folders).filter((f) => !f.completed_at).sort(byOrder);
  const areas = all.filter((f) => f.category === ParaCategory.Areas);
  const projects = all.filter((f) => f.category === ParaCategory.Projects);
  return {
    loose: projects.filter((p) => !p.parent_area_id || !areas.some((a) => a.id === p.parent_area_id)),
    areas: areas.map((a) => ({ area: a, projects: projects.filter((p) => p.parent_area_id === a.id) })),
  };
}

/** A marca do PALO: um quadrado com um "i" recortado, a cor do texto. */
function Brand() {
  const c = useColors();
  const cut = c.dark ? c.titlebar : c.bg;
  return (
    <View style={styles.brand} accessibilityRole="header" accessibilityLabel="PALO">
      <Svg width={16} height={16} viewBox="0 0 16 16">
        <Rect width={16} height={16} rx={4} fill={c.text} />
        <Circle cx={8} cy={5.2} r={1.6} fill={cut} />
        <Rect x={6.5} y={8.2} width={3} height={4.2} rx={1} fill={cut} />
      </Svg>
      <Text variant="crumb" style={{ fontSize: 13, letterSpacing: -0.3 }}>PALO</Text>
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
  const { dropHover, setSearchOpen } = useFrame();

  return (
    <View style={[styles.sidebar, { backgroundColor: c.sidebar, borderRightColor: c.border }]}>
      <View style={styles.sidebarTop}>
        <Brand />
      </View>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.nav}>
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

        {tree.loose.length > 0 && <SideLabel>Projetos</SideLabel>}
        {tree.loose.map((p) => <ProjectLink key={p.id} folder={p} active={path === `/folder/${p.id}`} />)}

        {tree.areas.length > 0 && <SideLabel>Áreas</SideLabel>}
        {tree.areas.map(({ area, projects }) => {
          const hovered = dropHover === `folder:${area.id}`;
          return (
            <View key={area.id} style={{ marginBottom: 4 }}>
              <Touchable
                onPress={() => router.navigate(`/folder/${area.id}`)}
                selected={path === `/folder/${area.id}` || hovered}
                rounded={radius.sm}
                style={[styles.area, hovered && { backgroundColor: c.accentSoft }]}
                accessibilityRole="link"
                accessibilityLabel={area.name || 'Sem nome'}
                {...webData({ drop: `folder:${area.id}` })}>
                <View style={[styles.areaDot, { backgroundColor: area.color_hex || c.accentText }]} />
                <Text variant="rowStrong" numberOfLines={1} style={{ flex: 1 }}>{area.name || 'Sem nome'}</Text>
              </Touchable>
              <View style={styles.subProjects}>
                {projects.map((p) => <SubProjectLink key={p.id} folder={p} active={path === `/folder/${p.id}`} />)}
              </View>
            </View>
          );
        })}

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

/** O contador de atrasadas: a etiqueta vermelha suave do Juice. */
function AlertCount({ n }: { n: number }) {
  const c = useColors();
  return (
    <View style={[styles.alert, { backgroundColor: c.dangerSoft }]}>
      <Text variant="badge" color="danger" style={tabular}>{n}</Text>
    </View>
  );
}

export function NavLink({ nav, active, large }: { nav: Nav; active: boolean; large?: boolean }) {
  const c = useColors();
  const { dropHover } = useFrame();
  // Uma tarefa arrastada por cima: a lista acende-se para dizer "larga aqui".
  const hovered = !!nav.drop && dropHover === nav.drop;
  const label = [nav.label, nav.alert ? `${nav.alert} com prazo ultrapassado` : null, nav.count ? `${nav.count}` : null].filter(Boolean).join(', ');
  const counts = (
    <>
      {nav.alert ? <AlertCount n={nav.alert} /> : null}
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
          icon={<ProgressPie value={p.ratio} color={active ? c.accentText : c.iconSidebar} size={14} />}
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
        <ProgressPie value={p.ratio} color={active ? c.text : undefined} size={16} />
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
      <Text variant="row" color={active ? 'text' : 'textSidebar'} numberOfLines={1} style={{ fontSize: 12 }}>{folder.name || 'Novo projeto'}</Text>
    </Touchable>
  );
}

const styles = StyleSheet.create({
  // A sidebar do Juice: 224 de largura, um fio à direita, a marca no topo à
  // altura da barra de topo, e as definições num rodapé com um fio por cima.
  sidebar: { width: layout.sidebarWidth, borderRightWidth: 1 },
  sidebarTop: { height: layout.topbarHeight, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center' },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  nav: { paddingTop: 6, paddingBottom: 14, paddingHorizontal: 10, gap: 2 },
  group: { gap: 2, marginTop: 10 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 9, height: 30, paddingHorizontal: 10 },
  sideLabel: { marginTop: 16, marginBottom: 4, paddingHorizontal: 10 },
  area: { flexDirection: 'row', alignItems: 'center', gap: 9, height: 28, paddingHorizontal: 10 },
  areaDot: { width: 7, height: 7, borderRadius: 4 },
  subProjects: { paddingLeft: 16, marginTop: 1, gap: 1 },
  sub: { height: 25, paddingHorizontal: 10, justifyContent: 'center' },
  footer: { padding: 10, gap: 2, borderTopWidth: 1 },
  alert: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: radius.xs },
  link: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 32, paddingHorizontal: space[2] },
  linkLarge: { minHeight: 46, gap: 14 },
  fab: { position: 'absolute', right: space[5], width: 56, height: 56, borderRadius: 28 },
  fabHit: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
