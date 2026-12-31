import { BlurView } from 'expo-blur';
import { router, usePathname } from 'expo-router';
import { Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useCard } from './cardState';
import { Glyph, type GlyphName } from './Glyphs';
import { Press, Words } from './kit';
import { C } from './look';

const tabs: { href: '/today' | '/upcoming' | '/lists' | '/notes'; title: string; icon: GlyphName }[] = [
  { href: '/today', title: 'Hoje', icon: 'star' },
  { href: '/upcoming', title: 'Em breve', icon: 'calendar' },
  { href: '/lists', title: 'Listas', icon: 'grid' },
  { href: '/notes', title: 'Notas', icon: 'note' },
];

export const isTab = (path: string) => tabs.some((t) => t.href === path);
/** Um projeto aberto continua a ser das Listas. A escrever uma nota, a procurar e nas definições não há barra. */
const tabOf = (path: string) => (path.startsWith('/folder/') ? '/lists' : isTab(path) ? path : '');

/** O espaço que a barra ocupa por baixo das listas. */
export const NAV_SPACE = 104;

/** O fundo de vidro da barra. No Android sai caro: fica só a cor, menos transparente. */
export const Glass = () => (
  <>
    {Platform.OS === 'android' ? null : <BlurView tint="dark" intensity={50} style={StyleSheet.absoluteFill} />}
    <View style={[StyleSheet.absoluteFill, { backgroundColor: Platform.OS === 'android' ? 'rgba(44, 46, 51, 0.97)' : 'rgba(44, 46, 51, 0.74)' }]} />
  </>
);

/** A navegação numa pílula de vidro e, à parte, o botão que cria. */
export function NavBar() {
  const insets = useSafeAreaInsets();
  const path = usePathname();
  const { plus } = useCard();
  const here = tabOf(path);
  if (!here) return null;
  return (
    <View pointerEvents="box-none" style={[styles.bar, { bottom: Math.max(insets.bottom, 16) }]}>
      <View style={styles.pill}>
        <Glass />
        <View accessibilityRole="tablist" style={styles.tabs}>
          {tabs.map((t) => {
            const on = here === t.href;
            // Com um projeto aberto por cima, fecha-o; entre os ecrãs da barra só se troca.
            const ink = on ? C.ink : C.sec;
            return (
              <Press key={t.title} onPress={() => (isTab(path) ? router.navigate(t.href) : router.dismissTo(t.href))} accessibilityRole="tab" accessibilityState={{ selected: on }} style={[styles.tab, on && { backgroundColor: 'rgba(255, 255, 255, 0.13)' }]}>
                <Glyph name={t.icon} size={21} color={ink} />
                <Words size={11} line={14} weight="medium" color={ink} numberOfLines={1} maxFontSizeMultiplier={1.1}>{t.title}</Words>
              </Press>
            );
          })}
        </View>
      </View>
      <Press onPress={plus} accessibilityLabel={here === '/notes' ? 'Nova nota' : 'Nova tarefa'} style={styles.plus}>
        <Glyph name="plus" size={28} color={C.on} weight={2.4} />
      </Press>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { position: 'absolute', left: 16, right: 16, flexDirection: 'row', alignItems: 'center', gap: 12 },
  pill: { flex: 1, borderRadius: 32, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(255, 255, 255, 0.08)' },
  tabs: { flexDirection: 'row', padding: 4 },
  tab: { flex: 1, height: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center', gap: 3 },
  plus: { width: 64, height: 64, borderRadius: 32, backgroundColor: C.acc, alignItems: 'center', justifyContent: 'center', boxShadow: '0 14px 34px rgba(0, 0, 0, 0.45)' },
});
