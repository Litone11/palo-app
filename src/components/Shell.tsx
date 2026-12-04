import Ionicons from '@expo/vector-icons/Ionicons';
import { router, usePathname } from 'expo-router';
import { createContext, useContext, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { byOrder, live, useStore } from '@/lib/store';
import { ParaCategory, type Folder } from '@/lib/types';
import { space } from '@/theme/palette';
import { useColors } from '@/theme/theme';

import { TaskEditor } from './tasks';
import { Dot, T, useIsWide, type IconName } from './ui';

type Nav = { href: string; label: string; icon: IconName; match: (p: string) => boolean };

const sections: Nav[] = [
  { href: '/', label: 'Dashboard', icon: 'grid-outline', match: (p) => p === '/' },
  { href: '/tasks', label: 'Tarefas', icon: 'checkbox-outline', match: (p) => p.startsWith('/tasks') },
  { href: '/calendar', label: 'Calendário', icon: 'calendar-outline', match: (p) => p.startsWith('/calendar') },
  { href: '/notes', label: 'Notas', icon: 'document-text-outline', match: (p) => p.startsWith('/notes') || p.startsWith('/note/') },
];

const library: Nav[] = [
  { href: '/archive', label: 'Arquivo', icon: 'archive-outline', match: (p) => p.startsWith('/archive') },
  { href: '/trash', label: 'Lixo', icon: 'trash-outline', match: (p) => p.startsWith('/trash') },
  { href: '/settings', label: 'Definições', icon: 'settings-outline', match: (p) => p.startsWith('/settings') },
];

/** Qualquer ecrã abre o editor de uma tarefa através disto. */
const EditorContext = createContext<(id: string) => void>(() => {});
export const useOpenTask = () => useContext(EditorContext);

/**
 * A moldura da app. Em ecrãs largos é a sidebar da app Swift — secções em
 * cima, a árvore área → projeto no meio, a biblioteca em baixo. No telemóvel
 * é uma barra de separadores em baixo, como numa app nativa.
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
      {editing && <TaskEditor taskId={editing} onClose={() => setEditing(null)} />}
    </EditorContext.Provider>
  );
}

function Sidebar() {
  const c = useColors();
  const path = usePathname();
  const { folders } = useStore();
  const all = live(folders).sort(byOrder);
  const areas = all.filter((f) => f.category === ParaCategory.Areas);
  const projects = all.filter((f) => f.category === ParaCategory.Projects);
  const loose = projects.filter((p) => !p.parent_area_id || !areas.some((a) => a.id === p.parent_area_id));
  const resources = all.filter((f) => f.category === ParaCategory.Resources);

  return (
    <View style={[styles.sidebar, { backgroundColor: c.side, borderRightColor: c.line }]}>
      <View style={styles.brand}>
        <View style={[styles.logo, { backgroundColor: c.accent }]}>
          <Text style={{ color: c.onAccent, fontWeight: '800', fontSize: 13 }}>P</Text>
        </View>
        <T variant="heading">PALO</T>
      </View>
      {sections.map((n) => <SideLink key={n.href} nav={n} active={n.match(path)} />)}

      <ScrollView style={{ flex: 1, marginTop: space.lg }} contentContainerStyle={{ paddingBottom: space.lg }}>
        <View style={styles.groupHead}>
          <T variant="eyebrow" tone="textFaint">Áreas</T>
          <Pressable onPress={() => router.navigate('/folder/new?category=1')} hitSlop={8} accessibilityLabel="Nova área">
            <Ionicons name="add" size={16} color={c.textMuted} />
          </Pressable>
        </View>
        {areas.map((a) => (
          <View key={a.id}>
            <FolderLink folder={a} path={path} />
            {projects.filter((p) => p.parent_area_id === a.id).map((p) => <FolderLink key={p.id} folder={p} path={path} indent />)}
          </View>
        ))}
        {(loose.length > 0 || areas.length === 0) && (
          <>
            <View style={[styles.groupHead, { marginTop: space.md }]}>
              <T variant="eyebrow" tone="textFaint">Projetos</T>
              <Pressable onPress={() => router.navigate('/folder/new?category=0')} hitSlop={8} accessibilityLabel="Novo projeto">
                <Ionicons name="add" size={16} color={c.textMuted} />
              </Pressable>
            </View>
            {loose.map((p) => <FolderLink key={p.id} folder={p} path={path} />)}
          </>
        )}
        {resources.length > 0 && (
          <>
            <View style={[styles.groupHead, { marginTop: space.md }]}>
              <T variant="eyebrow" tone="textFaint">Recursos</T>
            </View>
            {resources.map((p) => <FolderLink key={p.id} folder={p} path={path} />)}
          </>
        )}
      </ScrollView>

      <View style={[styles.library, { borderTopColor: c.line }]}>
        {library.map((n) => <SideLink key={n.href} nav={n} active={n.match(path)} compact />)}
      </View>
    </View>
  );
}

function SideLink({ nav, active, compact }: { nav: Nav; active: boolean; compact?: boolean }) {
  const c = useColors();
  return (
    <Pressable
      onPress={() => router.navigate(nav.href as never)}
      accessibilityLabel={nav.label}
      style={({ hovered }: { pressed: boolean; hovered?: boolean }) => [
        compact ? styles.compactLink : styles.link,
        active ? { backgroundColor: c.selection } : hovered && { backgroundColor: c.iconWell },
      ]}>
      <Ionicons name={nav.icon} size={compact ? 18 : 17} color={active ? c.accentText : c.textSecondary} />
      {!compact && <T variant="label" tone={active ? 'text' : 'textSecondary'}>{nav.label}</T>}
    </Pressable>
  );
}

function FolderLink({ folder, path, indent }: { folder: Folder; path: string; indent?: boolean }) {
  const c = useColors();
  const active = path === `/folder/${folder.id}`;
  return (
    <Pressable
      onPress={() => router.navigate(`/folder/${folder.id}`)}
      style={({ hovered }: { pressed: boolean; hovered?: boolean }) => [
        styles.link,
        { paddingLeft: indent ? 28 : 10, height: 30 },
        active ? { backgroundColor: c.selection } : hovered && { backgroundColor: c.iconWell },
      ]}>
      <Dot color={folder.color_hex} size={indent ? 6 : 8} />
      <T variant="label" tone={active ? 'text' : 'textSecondary'} numberOfLines={1} style={{ flex: 1 }}>{folder.name || 'Sem nome'}</T>
    </Pressable>
  );
}

const tabs: Nav[] = [
  sections[0],
  sections[1],
  sections[2],
  sections[3],
  { href: '/browse', label: 'Pastas', icon: 'folder-outline', match: (p) => ['/browse', '/folder', '/archive', '/trash', '/settings'].some((s) => p.startsWith(s)) },
];

function TabBar() {
  const c = useColors();
  const path = usePathname();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.tabBar, { backgroundColor: c.side, borderTopColor: c.line, paddingBottom: Math.max(insets.bottom, 8) }]}>
      {tabs.map((t) => {
        const active = t.match(path);
        return (
          <Pressable key={t.href} onPress={() => router.navigate(t.href as never)} style={styles.tab} accessibilityRole="tab" accessibilityState={{ selected: active }}>
            <Ionicons name={active ? (t.icon.replace('-outline', '') as IconName) : t.icon} size={22} color={active ? c.accent : c.textMuted} />
            <Text style={{ fontSize: 10.5, fontWeight: '500', color: active ? c.accentText : c.textMuted }}>{t.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  sidebar: { width: 248, borderRightWidth: StyleSheet.hairlineWidth, paddingTop: space.lg, paddingHorizontal: space.sm },
  brand: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: 10, marginBottom: space.lg },
  logo: { width: 24, height: 24, borderRadius: 7, alignItems: 'center', justifyContent: 'center' },
  link: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 34, paddingHorizontal: 10, borderRadius: 8 },
  compactLink: { width: 40, height: 36, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  groupHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 10, marginBottom: 4, height: 22 },
  library: { flexDirection: 'row', gap: 4, borderTopWidth: StyleSheet.hairlineWidth, paddingVertical: space.sm },
  tabBar: { flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 8 },
  tab: { flex: 1, alignItems: 'center', gap: 2 },
});
