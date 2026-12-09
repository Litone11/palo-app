import { Redirect, router, type Href } from 'expo-router';
import { View } from 'react-native';

import { useFrame } from '@/components/editing';
import { NavLink, ProjectLink, useFolderTree, useNavGroups } from '@/components/Shell';
import { layout, space } from '@/theme/tokens';
import { Icon, IconButton, Page, Text, Touchable, useIsWide, type IconName } from '@/ui';

/**
 * Nos ecrãs largos a sidebar já mostra as listas, por isso abre-se no Painel.
 * No telemóvel, o ecrã de entrada é a própria lista de navegação: tocar numa
 * linha empurra-a, e o gesto de voltar traz de novo aqui.
 */
export default function Home() {
  const wide = useIsWide();
  const groups = useNavGroups();
  const tree = useFolderTree();
  const { setSearchOpen } = useFrame();
  if (wide) return <Redirect href="/dashboard" />;

  return (
    <Page title="PALO" root actions={<IconButton icon="search" label="Procurar" onPress={() => setSearchOpen(true)} />}>
      {groups.map((group, i) => (
        <View key={i} style={{ marginBottom: space[5] }}>
          {group.map((n) => <NavLink key={n.href} nav={n} active={false} large />)}
        </View>
      ))}

      {tree.loose.map((p) => <ProjectLink key={p.id} folder={p} active={false} large />)}
      {tree.areas.map(({ area, projects }) => (
        <View key={area.id} style={{ marginTop: space[6] }}>
          <Touchable onPress={() => router.navigate(`/folder/${area.id}`)} accessibilityRole="link" accessibilityLabel={area.name || 'Sem nome'} style={{ flexDirection: 'row', alignItems: 'center', gap: space[2], minHeight: layout.rowHeight, paddingHorizontal: space[2] }}>
            <Icon name="cube-outline" size={16} color="textTertiary" />
            <Text variant="control" color="textTertiary" style={{ flex: 1, fontSize: 14, letterSpacing: 0.1 }} numberOfLines={1}>{area.name || 'Sem nome'}</Text>
            <Icon name="chevron-forward" size={14} color="textQuaternary" />
          </Touchable>
          {projects.map((p) => <ProjectLink key={p.id} folder={p} active={false} large />)}
        </View>
      ))}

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
  return (
    <Touchable onPress={() => router.navigate(href)} accessibilityRole="link" accessibilityLabel={label} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 46, paddingHorizontal: space[2] }}>
      <View style={{ width: 20, alignItems: 'center' }}>
        <Icon name={icon} size={20} color="textTertiary" />
      </View>
      <Text variant="row" color="textSecondary" style={{ flex: 1, fontSize: 17 }}>{label}</Text>
    </Touchable>
  );
}
