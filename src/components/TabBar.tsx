import { router, usePathname, type Href } from 'expo-router';
import { Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useStore } from '@/lib/store';
import { useColors } from '@/theme/theme';
import { hue, radius, space } from '@/theme/tokens';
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
      <View style={[styles.pill, { backgroundColor: c.raised, borderColor: c.raisedBorder }, shadow]} accessibilityRole="tablist">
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
      </View>
      <View style={[styles.add, glow]}>
        <Touchable rounded={radius.full} style={styles.addHit} accessibilityLabel={path === '/notes' ? 'Nova nota' : 'Nova tarefa'} onPress={add}>
          <Icon name="add" size={30} color="onAccent" />
        </Touchable>
      </View>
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
  add: { width: 60, height: 60, borderRadius: 30, backgroundColor: hue.green },
  addHit: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
