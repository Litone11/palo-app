import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { IconPress, Words } from './kit';
import { C } from './look';

/** Um dos ecrãs da navegação: o nome em grande e os botões dele à direita. */
export function Screen({ title, beside, actions, children }: { title: string; beside?: string; actions?: ReactNode; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, paddingTop: insets.top || 12 }}>
      <View style={styles.header}>
        <View style={styles.title}>
          <Words accessibilityRole="header" weight="display" size={32} line={38} numberOfLines={1} style={{ letterSpacing: -0.8 }}>{title}</Words>
          {!!beside && <Words color={C.sec} numberOfLines={1} style={{ flexShrink: 1 }}>{beside}</Words>}
        </View>
        <View style={styles.actions}>{actions}</View>
      </View>
      {children}
    </View>
  );
}

/** `only` abre a pesquisa já só com as notas. */
export const SearchPress = ({ only }: { only?: 'note' }) => (
  <IconPress filled name="search" label={only ? 'Procurar nas notas' : 'Procurar'} onPress={() => router.push(only ? `/search?only=${only}` : '/search')} />
);

/** Voltar ao ecrã de onde se veio; aberto por uma ligação, não há de onde. */
export const goBack = (home: '/today' | '/lists' | '/notes') => (router.canGoBack() ? router.back() : router.replace(home));

const styles = StyleSheet.create({
  header: { height: 60, paddingLeft: 24, paddingRight: 16, flexDirection: 'row', alignItems: 'center', gap: 12 },
  title: { flex: 1, flexDirection: 'row', alignItems: 'baseline', gap: 10 },
  actions: { flexDirection: 'row', gap: 8 },
});
