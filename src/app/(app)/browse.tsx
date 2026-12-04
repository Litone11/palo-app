import Ionicons from '@expo/vector-icons/Ionicons';
import { router, type Href } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { Card, Dot, IconButton, Screen, Section, T } from '@/components/ui';
import { folderTasks } from '@/lib/folders';
import { byOrder, live, useStore } from '@/lib/store';
import { ParaCategory, type Folder } from '@/lib/types';
import { space } from '@/theme/palette';
import { useColors } from '@/theme/theme';

/** No telemóvel, o que no ecrã largo está na sidebar: pastas e biblioteca. */
export default function Browse() {
  const { folders } = useStore();
  const all = live(folders).sort(byOrder);
  const areas = all.filter((f) => f.category === ParaCategory.Areas);
  const projects = all.filter((f) => f.category === ParaCategory.Projects);
  const resources = all.filter((f) => f.category === ParaCategory.Resources);

  return (
    <Screen title="Pastas">
      <Group title="Áreas" folders={areas} category={ParaCategory.Areas} />
      <Group title="Projetos" folders={projects} category={ParaCategory.Projects} />
      <Group title="Recursos" folders={resources} category={ParaCategory.Resources} />
      <Section title="Biblioteca">
        <Card padded={false} style={{ overflow: 'hidden' }}>
          <LinkRow icon="archive-outline" label="Arquivo" href="/archive" />
          <LinkRow icon="trash-outline" label="Lixo" href="/trash" />
          <LinkRow icon="settings-outline" label="Definições" href="/settings" />
        </Card>
      </Section>
    </Screen>
  );
}

function Group({ title, folders, category }: { title: string; folders: Folder[]; category: ParaCategory }) {
  const c = useColors();
  const store = useStore();
  return (
    <Section title={title} right={<IconButton icon="add" label={`Novo em ${title}`} size={18} onPress={() => router.navigate(`/folder/new?category=${category}`)} />}>
      <Card padded={false} style={{ overflow: 'hidden' }}>
        {folders.length === 0 ? (
          <View style={styles.row}><T variant="label" tone="textFaint">Nada ainda</T></View>
        ) : (
          folders.map((f) => {
            const open = folderTasks(f, store.folders, store.tasks).filter((t) => !t.is_completed).length;
            const area = store.folders.find((a) => a.id === f.parent_area_id);
            return (
              <Pressable key={f.id} onPress={() => router.navigate(`/folder/${f.id}`)} style={[styles.row, { borderBottomColor: c.rowLine }]}>
                <Dot color={f.color_hex} />
                <View style={{ flex: 1 }}>
                  <T variant="row" tone="textRow">{f.name || 'Sem nome'}</T>
                  {area && <T variant="caption" tone="textMuted">{area.name}</T>}
                </View>
                {open > 0 && <T variant="caption" tone="textMuted">{open}</T>}
                <Ionicons name="chevron-forward" size={16} color={c.textFaint} />
              </Pressable>
            );
          })
        )}
      </Card>
    </Section>
  );
}

function LinkRow({ icon, label, href }: { icon: 'archive-outline' | 'trash-outline' | 'settings-outline'; label: string; href: Href }) {
  const c = useColors();
  return (
    <Pressable onPress={() => router.navigate(href)} style={[styles.row, { borderBottomColor: c.rowLine }]}>
      <Ionicons name={icon} size={18} color={c.textSecondary} />
      <T variant="row" tone="textRow" style={{ flex: 1 }}>{label}</T>
      <Ionicons name="chevron-forward" size={16} color={c.textFaint} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 13, paddingHorizontal: space.md, borderBottomWidth: StyleSheet.hairlineWidth },
});
