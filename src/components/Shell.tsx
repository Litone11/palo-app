import { router, usePathname } from 'expo-router';
import { createContext, useContext, useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { inSmartList } from '@/lib/dates';
import { folderTasks, progress } from '@/lib/folders';
import { byOrder, live, useStore } from '@/lib/store';
import { ParaCategory, type Folder } from '@/lib/types';
import { layout, radius, space, tabular } from '@/theme/tokens';
import { useColors } from '@/theme/theme';
import { Anchored, Icon, IconButton, Menu, MenuItem, ProgressPie, Text, Touchable, useIsWide, type IconName } from '@/ui';

import { TaskEditor } from './tasks';

type Nav = { href: string; label: string; icon: IconName; tint: string; match: (p: string) => boolean };

/** Cada lista tem a sua cor no ícone — é o que deixa encontrá-la de relance. */
function useSections(): Nav[] {
  const c = useColors();
  return [
    { href: '/', label: 'Dashboard', icon: 'grid', tint: c.accent, match: (p) => p === '/' },
    { href: '/tasks', label: 'Tarefas', icon: 'star', tint: c.today, match: (p) => p.startsWith('/tasks') },
    { href: '/calendar', label: 'Calendário', icon: 'calendar', tint: c.danger, match: (p) => p.startsWith('/calendar') },
    { href: '/notes', label: 'Notas', icon: 'document-text', tint: c.evening, match: (p) => p.startsWith('/notes') || p.startsWith('/note/') },
  ];
}

/** Qualquer ecrã abre o editor de uma tarefa através disto. */
const EditorContext = createContext<(id: string) => void>(() => {});
export const useOpenTask = () => useContext(EditorContext);

/**
 * A moldura da app. Em ecrãs largos, uma sidebar discreta com as listas e a
 * árvore área → projeto; no telemóvel, separadores em baixo.
 */
export function Shell({ children }: { children: ReactNode }) {
  const c = useColors();
  const wide = useIsWide();
  const [editing, setEditing] = useState<string | null>(null);

  return (
    <EditorContext.Provider value={setEditing}>
      <View style={{ flex: 1, flexDirection: wide ? 'row' : 'column', backgroundColor: c.bg }}>
        {wide && <Sidebar />}
        <View style={{ flex: 1 }}>{children}</View>
        {!wide && <TabBar />}
      </View>
      <TaskEditor taskId={editing} onClose={() => setEditing(null)} />
    </EditorContext.Provider>
  );
}

function Sidebar() {
  const c = useColors();
  const path = usePathname();
  const sections = useSections();
  const { folders, tasks } = useStore();
  const all = live(folders).sort(byOrder);
  const areas = all.filter((f) => f.category === ParaCategory.Areas);
  const projects = all.filter((f) => f.category === ParaCategory.Projects);
  const loose = projects.filter((p) => !p.parent_area_id || !areas.some((a) => a.id === p.parent_area_id));
  const resources = all.filter((f) => f.category === ParaCategory.Resources);
  const todayCount = tasks.filter((t) => inSmartList(t, 'today')).length;

  return (
    <View style={[styles.sidebar, { backgroundColor: c.sidebar }]}>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingTop: space[10], paddingBottom: space[6], paddingHorizontal: space[3] }}>
        {sections.map((n) => (
          <SideLink key={n.href} nav={n} active={n.match(path)} count={n.href === '/tasks' ? todayCount : undefined} />
        ))}

        <View style={{ height: space[6] }} />
        {loose.map((p) => <ProjectLink key={p.id} folder={p} path={path} />)}

        {areas.map((a) => (
          <View key={a.id} style={{ marginTop: space[5] }}>
            <Touchable onPress={() => router.navigate(`/folder/${a.id}`)} selected={path === `/folder/${a.id}`} style={styles.link}>
              <Icon name="cube-outline" size={17} tint={a.color_hex} />
              <Text variant="rowStrong" numberOfLines={1} style={{ flex: 1 }}>{a.name || 'Sem nome'}</Text>
            </Touchable>
            {projects.filter((p) => p.parent_area_id === a.id).map((p) => <ProjectLink key={p.id} folder={p} path={path} />)}
          </View>
        ))}

        {resources.length > 0 && (
          <View style={{ marginTop: space[5] }}>
            <Text variant="label" color="textTertiary" style={{ paddingHorizontal: space[2], marginBottom: space[1] }}>Recursos</Text>
            {resources.map((r) => (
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
        </View>
        <IconButton icon="archive-outline" label="Arquivo" color={path.startsWith('/archive') ? 'accentText' : 'textTertiary'} onPress={() => router.navigate('/archive')} />
        <IconButton icon="trash-outline" label="Lixo" color={path.startsWith('/trash') ? 'accentText' : 'textTertiary'} onPress={() => router.navigate('/trash')} />
        <IconButton icon="settings-outline" label="Definições" color={path.startsWith('/settings') ? 'accentText' : 'textTertiary'} onPress={() => router.navigate('/settings')} />
      </View>

    </View>
  );
}

function SideLink({ nav, active, count }: { nav: Nav; active: boolean; count?: number }) {
  return (
    <Touchable onPress={() => router.navigate(nav.href as never)} selected={active} style={styles.link} accessibilityLabel={nav.label}>
      <Icon name={nav.icon} size={17} tint={nav.tint} />
      <Text variant="row" style={{ flex: 1 }}>{nav.label}</Text>
      {count ? <Text variant="meta" color="textTertiary" style={tabular}>{count}</Text> : null}
    </Touchable>
  );
}

function ProjectLink({ folder, path }: { folder: Folder; path: string }) {
  const { folders, tasks } = useStore();
  const p = progress(folderTasks(folder, folders, tasks));
  const open = p.total - p.done;
  return (
    <Touchable onPress={() => router.navigate(`/folder/${folder.id}`)} selected={path === `/folder/${folder.id}`} style={styles.link}>
      <View style={{ width: 17, alignItems: 'center' }}>
        <ProgressPie value={p.ratio} color={folder.color_hex} />
      </View>
      <Text variant="row" numberOfLines={1} style={{ flex: 1 }}>{folder.name || 'Novo projeto'}</Text>
      {open > 0 ? <Text variant="meta" color="textTertiary" style={tabular}>{open}</Text> : null}
    </Touchable>
  );
}

function TabBar() {
  const c = useColors();
  const path = usePathname();
  const sections = useSections();
  const insets = useSafeAreaInsets();
  const tabs: Nav[] = [
    ...sections,
    { href: '/browse', label: 'Pastas', icon: 'folder', tint: c.textSecondary, match: (p) => ['/browse', '/folder', '/archive', '/trash', '/settings'].some((s) => p.startsWith(s)) },
  ];
  return (
    <View style={[styles.tabBar, { backgroundColor: c.bg, borderTopColor: c.separator, paddingBottom: Math.max(insets.bottom, space[2]) }]}>
      {tabs.map((t) => {
        const active = t.match(path);
        return (
          <Touchable key={t.href} onPress={() => router.navigate(t.href as never)} rounded={radius.md} style={styles.tab} accessibilityRole="tab" accessibilityState={{ selected: active }}>
            <Icon name={(active ? t.icon : `${t.icon}-outline`) as IconName} size={22} color={active ? 'accent' : 'textTertiary'} />
            <Text variant="meta" color={active ? 'accentText' : 'textTertiary'} style={{ fontSize: 10.5 }}>{t.label}</Text>
          </Touchable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  sidebar: { width: layout.sidebarWidth },
  link: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 32, paddingHorizontal: space[2] },
  footer: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: space[3], paddingVertical: space[2] },
  tabBar: { flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 6, paddingHorizontal: space[2] },
  tab: { flex: 1, alignItems: 'center', gap: 2, paddingVertical: 4 },
});
