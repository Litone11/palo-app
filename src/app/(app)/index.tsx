import { Redirect, router, type Href } from 'expo-router';
import { View } from 'react-native';

import { useFrame } from '@/components/editing';
import { NavLink, ProjectLink, useFolderTree, useNavGroups } from '@/components/Shell';
import { space } from '@/theme/tokens';
import { Icon, IconButton, ListRow, Page, Text, Touchable, useIsWide, type IconName } from '@/ui';

/**
 * Nos ecrãs largos a sidebar já mostra as listas, por isso abre-se em "Hoje".
 * No telemóvel, o ecrã de entrada é a própria lista de navegação: tocar numa
 * linha empurra-a, e o gesto de voltar traz de novo aqui.
 */
export default function Home() {
  const wide = useIsWide();
  const groups = useNavGroups();
  const tree = useFolderTree();
  const { setSearchOpen } = useFrame();
  if (wide) return <Redirect href="/today" />;

  return (
    <Page title="PALO" root actions={<IconButton icon="search" label="Procurar" onPress={() => setSearchOpen(true)} />}>
      {groups.map((group, i) => (
        <View key={i} style={{ marginBottom: space[5] }}>
          {group.map((n) => <NavLink key={n.href} nav={n} active={false} large />)}
        </View>
      ))}

      {tree.loose.map((p) => <ProjectLink key={p.id} folder={p} active={false} large />)}
      {tree.areas.map(({ area, projects }) => (
        <View key={area.id} style={{ marginTop: space[5] }}>
          <Touchable onPress={() => router.navigate(`/folder/${area.id}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 46, paddingHorizontal: space[2] }}>
            <Icon name="cube-outline" size={20} tint={area.color_hex} />
            <Text variant="rowStrong" style={{ flex: 1, fontSize: 17 }} numberOfLines={1}>{area.name || 'Sem nome'}</Text>
          </Touchable>
          {projects.map((p) => <ProjectLink key={p.id} folder={p} active={false} large />)}
        </View>
      ))}
      {tree.resources.length > 0 && (
        <View style={{ marginTop: space[5] }}>
          <Text variant="label" color="textTertiary" style={{ paddingHorizontal: space[2], marginBottom: space[1] }}>Recursos</Text>
          {tree.resources.map((r) => (
            <ListRow key={r.id} leading={<Icon name="bookmark-outline" size={18} tint={r.color_hex} />} title={r.name || 'Sem nome'} onPress={() => router.navigate(`/folder/${r.id}`)} />
          ))}
        </View>
      )}

      <View style={{ marginTop: space[8] }}>
        <LinkRow icon="add-circle-outline" label="Nova lista" href="/folder/new?category=0" />
        <LinkRow icon="archive-outline" label="Arquivo" href="/archive" />
        <LinkRow icon="trash-outline" label="Lixo" href="/trash" />
        <LinkRow icon="settings-outline" label="Definições" href="/settings" />
      </View>
    </Page>
  );
}

function LinkRow({ icon, label, href }: { icon: IconName; label: string; href: Href }) {
  return <ListRow leading={<Icon name={icon} size={18} color="textTertiary" />} title={label} onPress={() => router.navigate(href)} />;
}
