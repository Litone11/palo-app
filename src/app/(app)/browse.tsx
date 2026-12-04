import { router, type Href } from 'expo-router';
import { View } from 'react-native';

import { folderTasks, progress } from '@/lib/folders';
import { byOrder, live, useStore } from '@/lib/store';
import { ParaCategory, type Folder } from '@/lib/types';
import { space, tabular } from '@/theme/tokens';
import { Icon, IconButton, ListRow, Page, ProgressPie, SectionHeader, Text, type IconName } from '@/ui';

/** No telemóvel, o que nos ecrãs largos está na sidebar: pastas e biblioteca. */
export default function Browse() {
  const { folders } = useStore();
  const all = live(folders).sort(byOrder);
  return (
    <Page title="Pastas">
      <Group title="Projetos" folders={all.filter((f) => f.category === ParaCategory.Projects)} category={ParaCategory.Projects} first />
      <Group title="Áreas" folders={all.filter((f) => f.category === ParaCategory.Areas)} category={ParaCategory.Areas} />
      <Group title="Recursos" folders={all.filter((f) => f.category === ParaCategory.Resources)} category={ParaCategory.Resources} />
      <SectionHeader title="Biblioteca" />
      <LinkRow icon="archive-outline" label="Arquivo" href="/archive" />
      <LinkRow icon="trash-outline" label="Lixo" href="/trash" />
      <LinkRow icon="settings-outline" label="Definições" href="/settings" />
    </Page>
  );
}

function Group({ title, folders, category, first }: { title: string; folders: Folder[]; category: ParaCategory; first?: boolean }) {
  const store = useStore();
  return (
    <View>
      <SectionHeader
        title={title}
        style={first ? { marginTop: 0 } : undefined}
        trailing={<IconButton icon="add" label={`Novo em ${title}`} size={17} color="textTertiary" onPress={() => router.navigate(`/folder/new?category=${category}`)} />}
      />
      {folders.length === 0 && <Text variant="meta" color="textTertiary" style={{ padding: space[2] }}>Nada ainda.</Text>}
      {folders.map((f) => {
        const pr = progress(folderTasks(f, store.folders, store.tasks));
        const area = store.folders.find((a) => a.id === f.parent_area_id);
        const leading =
          category === ParaCategory.Projects ? <ProgressPie value={pr.ratio} color={f.color_hex} size={16} /> : <Icon name={category === ParaCategory.Areas ? 'cube-outline' : 'bookmark-outline'} size={17} tint={f.color_hex} />;
        return (
          <ListRow
            key={f.id}
            leading={leading}
            title={f.name || 'Sem nome'}
            detail={area?.name}
            trailing={pr.total - pr.done > 0 ? <Text variant="meta" color="textTertiary" style={tabular}>{pr.total - pr.done}</Text> : undefined}
            onPress={() => router.navigate(`/folder/${f.id}`)}
          />
        );
      })}
    </View>
  );
}

function LinkRow({ icon, label, href }: { icon: IconName; label: string; href: Href }) {
  return <ListRow leading={<Icon name={icon} size={18} color="textSecondary" />} title={label} trailing={<Icon name="chevron-forward" size={15} color="textQuaternary" />} onPress={() => router.navigate(href)} />;
}
