import { GlassView, isGlassEffectAPIAvailable } from 'expo-glass-effect';
import { router, usePathname, type Href } from 'expo-router';
import { Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useStore } from '@/lib/store';
import { useColors } from '@/theme/theme';
import { hue, radius, space, withAlpha } from '@/theme/tokens';
import { Icon, Text, Touchable, type IconName } from '@/ui';

import { useFrame } from './editing';

type Tab = { href: Href; path: string; label: string; icon: IconName; iconOn: IconName };

const tabs: Tab[] = [
  { href: '/', path: '/', label: 'Hoje', icon: 'home-outline', iconOn: 'home' },
  { href: '/upcoming', path: '/upcoming', label: 'Calendário', icon: 'calendar-clear-outline', iconOn: 'calendar-clear' },
  { href: '/lists' as Href, path: '/lists', label: 'Listas', icon: 'list-outline', iconOn: 'list' },
  { href: '/notes', path: '/notes', label: 'Notas', icon: 'document-text-outline', iconOn: 'document-text' },
];

/** Os ecrãs que têm a barra de baixo: os quatro separadores. */
export const tabPaths = tabs.map((t) => t.path);

/**
 * A navegação do telemóvel: uma cápsula a flutuar em baixo com os quatro
 * separadores (o ativo mostra o nome) e, à parte, o + verde. Trocar de
 * separador substitui o ecrã, como numa barra de separadores do iOS.
 *
 * No iOS 26 a cápsula e o + são Liquid Glass nativo (GlassView, do
 * expo-glass-effect): o vidro deixa ver o conteúdo por trás e reage ao
 * toque. Na web (a PWA) o efeito é aproximado com CSS — fundo translúcido
 * e backdrop-filter. Sem a API (iOS antigo, Android), fica o aspeto sólido
 * de antes, com a cor e a sombra.
 */
export function TabBar() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const path = usePathname();
  const { addTask, addNote } = useStore();
  const { open, defaults, selecting, editing } = useFrame();
  // Durante uma seleção a barra das ações ocupa o fundo; com uma tarefa aberta,
  // a barra sai da frente para não tapar o editor.
  if (selecting || editing) return null;

  // Liquid Glass só existe no iOS 26+; nas outras plataformas o GlassView
  // cai para uma View normal, por isso o fundo sólido só se aplica sem vidro.
  const glass = Platform.OS === 'ios' && isGlassEffectAPIAvailable();
  const scheme = c.dark ? 'dark' : 'light';
  // Na web o GlassView é uma View normal: o efeito de vidro faz-se com CSS —
  // fundo translúcido, desfoque do que está por trás e um filete claro em cima.
  const webPill = Platform.OS === 'web'
    ? { backgroundColor: withAlpha(c.raised, 0.72), backdropFilter: 'blur(20px) saturate(180%)', boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.22), 0 10px 30px rgba(0,0,0,0.35)' } as object
    : undefined;
  const webAdd = Platform.OS === 'web'
    ? { backgroundColor: withAlpha(hue.green, 0.85), backdropFilter: 'blur(16px) saturate(160%)', boxShadow: `0 0 26px ${hue.green}73, inset 0 1px 0 rgba(255,255,255,0.35)` } as object
    : undefined;

  const add = () => {
    if (path === '/notes') return router.navigate(`/note/${addNote().id}`);
    const task = addTask(defaults);
    if (Platform.OS !== 'web') return open(task.id, { discardIfEmpty: true });
    // Sem data nem pasta vai para a Entrada, que está no Hoje: abre-se lá, na lista.
    if (!task.when_date && !task.folder_id && path !== '/') router.replace('/');
    open(task.id, { discardIfEmpty: true, inline: true });
  };

  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom: insets.bottom + space[3] }]}>
      <GlassView
        isInteractive
        glassEffectStyle="regular"
        colorScheme={scheme}
        style={[styles.pill, { borderColor: c.raisedBorder }, !glass && { backgroundColor: c.raised }, !glass && shadow, webPill]}
        accessibilityRole="tablist">
        {tabs.map((t) => {
          const on = path === t.path;
          return (
            <Touchable
              key={t.path}
              rounded={radius.full}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              accessibilityLabel={t.label}
              onPress={() => !on && router.replace(t.href)}
              style={[styles.tab, on && [styles.tabOn, { backgroundColor: c.chip }]]}>
              <Icon name={on ? t.iconOn : t.icon} size={21} color={on ? 'text' : 'textTertiary'} />
              {on && <Text variant="control" style={styles.label}>{t.label}</Text>}
            </Touchable>
          );
        })}
      </GlassView>
      <GlassView
        isInteractive
        glassEffectStyle="clear"
        tintColor={hue.green}
        colorScheme={scheme}
        style={[styles.add, !glass && { backgroundColor: hue.green }, !glass && glow, webAdd]}>
        <Touchable rounded={radius.full} style={styles.addHit} accessibilityLabel={path === '/notes' ? 'Nova nota' : 'Nova tarefa'} onPress={add}>
          <Icon name="add" size={30} color="onAccent" />
        </Touchable>
      </GlassView>
    </View>
  );
}

// Na web a sombra e o brilho são CSS; no iOS, a sombra nativa.
const shadow = Platform.select({ web: { boxShadow: '0 10px 30px rgba(0,0,0,0.35)' } as object, default: { shadowColor: '#000', shadowOpacity: 0.35, shadowRadius: 20, shadowOffset: { width: 0, height: 8 } } });
const glow = Platform.select({ web: { boxShadow: `0 0 26px ${hue.green}73, inset 0 1px 0 rgba(255,255,255,0.25)` } as object, default: { shadowColor: hue.green, shadowOpacity: 0.5, shadowRadius: 16, shadowOffset: { width: 0, height: 0 } } });

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: space[4], right: space[4], flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 2, padding: 5, borderRadius: radius.full, borderWidth: StyleSheet.hairlineWidth },
  tab: { height: 48, minWidth: 50, borderRadius: radius.full, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  tabOn: { paddingHorizontal: 16 },
  label: { fontSize: 15 },
  add: { width: 60, height: 60, borderRadius: 30 },
  addHit: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
