import { Redirect, router, type Href } from 'expo-router';
import { Children, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { useFrame } from '@/components/editing';
import { NavLink, ProjectLink, useFolderTree, useNavGroups } from '@/components/Shell';
import { radius, space } from '@/theme/tokens';
import { useColors } from '@/theme/theme';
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
      {/* Como nas Definições do iPhone: cada grupo num cartão de cantos redondos. */}
      {/* Dois cartões só: as listas do dia a dia, e o resto (Registo, Notas, Revisão). */}
      {[groups.slice(0, 2).flat(), groups.slice(2).flat()].filter((g) => g.length).map((group, i) => (
        <Group key={i}>{group.map((n) => <NavLink key={n.href} nav={n} active={false} large />)}</Group>
      ))}

      {tree.loose.length > 0 && <Group>{tree.loose.map((p) => <ProjectLink key={p.id} folder={p} active={false} large />)}</Group>}
      {tree.areas.map(({ area, projects }) => (
        <View key={area.id}>
          <Touchable onPress={() => router.navigate(`/folder/${area.id}`)} accessibilityRole="link" accessibilityLabel={area.name || 'Sem nome'} style={styles.areaHead}>
            <Text variant="control" color="textTertiary" style={styles.areaName} numberOfLines={1}>{area.name || 'Sem nome'}</Text>
            <Icon name="chevron-forward" size={14} color="textQuaternary" />
          </Touchable>
          {projects.length > 0 && <Group>{projects.map((p) => <ProjectLink key={p.id} folder={p} active={false} large />)}</Group>}
        </View>
      ))}

      <Group>
        <LinkRow icon="add-circle-outline" label="Nova lista" href="/folder/new?category=0" />
        <LinkRow icon="archive-outline" label="Arquivo" href="/archive" />
        <LinkRow icon="trash-outline" label="Lixo" href="/trash" />
        <LinkRow icon="settings-outline" label="Definições" href="/settings" />
      </Group>
    </Page>
  );
}

/** Um cartão de cantos redondos com as linhas lá dentro, separadas por um fio que começa depois do ícone. */
function Group({ children }: { children: ReactNode }) {
  const c = useColors();
  const rows = Children.toArray(children);
  return (
    <View style={[styles.group, { backgroundColor: c.card }]}>
      {rows.map((row, i) => (
        <View key={i}>
          {i > 0 && <View style={[styles.rule, { backgroundColor: c.rowLine }]} />}
          {row}
        </View>
      ))}
    </View>
  );
}

function LinkRow({ icon, label, href }: { icon: IconName; label: string; href: Href }) {
  return (
    <Touchable onPress={() => router.navigate(href)} accessibilityRole="link" accessibilityLabel={label} style={styles.linkRow}>
      <View style={{ width: 20, alignItems: 'center' }}>
        <Icon name={icon} size={20} color="textSecondary" />
      </View>
      <Text variant="row" style={{ flex: 1, fontSize: 17 }}>{label}</Text>
      <Icon name="chevron-forward" size={14} color="textQuaternary" />
    </Touchable>
  );
}

const styles = StyleSheet.create({
  group: { borderRadius: radius.lg, overflow: 'hidden', marginBottom: space[5], paddingHorizontal: space[2] },
  rule: { height: StyleSheet.hairlineWidth, marginLeft: 34 + space[2] },
  areaHead: { flexDirection: 'row', alignItems: 'center', gap: space[2], minHeight: 32, paddingHorizontal: space[3], marginTop: space[2], marginBottom: space[1] },
  areaName: { flex: 1, fontSize: 13, letterSpacing: 0.2 },
  linkRow: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 48, paddingHorizontal: space[2] },
});
