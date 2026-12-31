import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { goBack } from './Header';
import { Glyph, type GlyphName } from './Glyphs';
import { Press, Words } from './kit';
import type { Tone } from './look';

/** O cimo de um projeto ou de uma nota, na cor do sítio: voltar, as opções e o nome. */
export function ColorHead({ tone, home, label, onMore, bottom, middle, children }: { tone: Tone; home: '/lists' | '/notes'; label: string; onMore?: () => void; bottom: number; /** O nome em pequeno, quando o grande não cabe. */ middle?: string; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const round = (name: GlyphName, say: string, go: () => void) => (
    <Press onPress={go} accessibilityLabel={say} style={[styles.round, { backgroundColor: tone.edge }]}><Glyph name={name} size={name === 'back' ? 22 : 20} weight={2} /></Press>
  );
  return (
    <View style={[styles.head, { backgroundColor: tone.fill, paddingTop: insets.top || 12, paddingBottom: bottom }]}>
      <View style={styles.bar}>
        {round('back', label, () => goBack(home))}
        {!!middle && <Words weight="display" size={17} line={22} numberOfLines={1} style={styles.middle}>{middle}</Words>}
        {onMore && round('more', 'Mais opções', onMore)}
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  head: { borderBottomLeftRadius: 32, borderBottomRightRadius: 32 },
  bar: { height: 52, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  middle: { flex: 1, textAlign: 'center', paddingHorizontal: 12 },
  round: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
});
