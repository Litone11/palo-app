import { GlassView, isGlassEffectAPIAvailable } from 'expo-glass-effect';
import { router, usePathname, type Href } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { haptic } from '@/lib/haptics';
import { useStore } from '@/lib/store';
import { spring } from '@/theme/motion';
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
 * separadores e, à parte, o + verde. Como a barra do iOS 26: uma lente
 * desliza para o separador escolhido, e pode-se arrastar o dedo pela
 * cápsula; a lente segue-o e, ao largar, vai-se para onde ficou. Trocar de
 * separador substitui o ecrã, sem empilhar.
 *
 * No iOS 26 a cápsula e o + são Liquid Glass nativo (GlassView, do
 * expo-glass-effect). Na web (a PWA) o vidro faz-se com CSS — fundo
 * translúcido e backdrop-filter. Sem a API (iOS antigo, Android), fica o
 * aspeto sólido, com a cor e a sombra.
 */
export function TabBar() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const path = usePathname();
  const { addTask, addNote } = useStore();
  const { open, defaults, selecting, editing } = useFrame();
  const active = Math.max(0, tabs.findIndex((t) => t.path === path));

  // A posição da lente, em separadores (0 a 3; fracionária enquanto anda).
  const pos = useSharedValue(active);
  const lift = useSharedValue(0);
  const width = useSharedValue(0);
  const [hover, setHoverState] = useState<number | null>(null);
  const hovered = useRef<number | null>(null);
  const setHover = (i: number | null) => {
    hovered.current = i;
    setHoverState(i);
  };
  const dragging = useRef(false);
  useEffect(() => {
    if (!dragging.current) pos.set(withSpring(active, spring.standard));
  }, [active, pos]);

  // Onde está o dedo, em separadores; a lente fica centrada debaixo dele.
  const at = (x: number) => {
    const w = width.get() / tabs.length;
    return w ? Math.min(tabs.length - 1, Math.max(0, x / w - 0.5)) : active;
  };
  const go = (i: number) => {
    if (i !== active) {
      haptic('select');
      router.replace(tabs[i].href);
    }
  };
  const pan = usePanGesture({
    minDistance: 0,
    runOnJS: true,
    onBegin: (e) => {
      dragging.current = true;
      lift.set(withSpring(1, spring.snappy));
      setHover(Math.round(at(e.x - PAD)));
    },
    onUpdate: (e) => {
      // Um toque não arrasta: a lente só segue o dedo quando ele anda, senão desliza ao largar.
      if (Math.abs(e.translationX) < 6) return;
      const p = at(e.x - PAD);
      pos.set(p);
      const i = Math.round(p);
      if (i !== hovered.current) {
        setHover(i);
        haptic('select');
      }
    },
    onFinalize: (e) => {
      dragging.current = false;
      const i = Math.round(at(e.x - PAD));
      lift.set(withSpring(0, spring.snappy));
      pos.set(withSpring(i, spring.standard));
      setHover(null);
      go(i);
    },
  });

  const lens = useAnimatedStyle(() => {
    const w = width.get() / tabs.length;
    return { width: w, transform: [{ translateX: pos.get() * w }, { scale: 1 + lift.get() * 0.08 }] };
  });

  // Durante uma seleção a barra das ações ocupa o fundo; com uma tarefa aberta,
  // a barra sai da frente para não tapar o editor.
  if (selecting || editing) return null;

  // Liquid Glass só existe no iOS 26+; nas outras plataformas o GlassView
  // cai para uma View normal, por isso o fundo sólido só se aplica sem vidro.
  const glass = Platform.OS === 'ios' && isGlassEffectAPIAvailable();
  const scheme = c.dark ? 'dark' : 'light';
  const webPill = Platform.OS === 'web'
    ? { backgroundColor: withAlpha(c.raised, 0.72), backdropFilter: 'blur(20px) saturate(180%)', boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.22), 0 10px 30px rgba(0,0,0,0.35)', touchAction: 'none', userSelect: 'none' } as object
    : undefined;
  const webAdd = Platform.OS === 'web'
    ? { backgroundColor: withAlpha(hue.green, 0.85), backdropFilter: 'blur(16px) saturate(160%)', boxShadow: `0 0 26px ${hue.green}73, inset 0 1px 0 rgba(255,255,255,0.35)` } as object
    : undefined;
  const lit = hover ?? active;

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
      <GestureDetector gesture={pan}>
        <GlassView
          isInteractive
          glassEffectStyle="regular"
          colorScheme={scheme}
          style={[styles.pill, { borderColor: c.raisedBorder }, !glass && { backgroundColor: c.raised }, !glass && shadow, webPill]}
          accessibilityRole="tablist">
          <View style={styles.track} onLayout={(e) => width.set(e.nativeEvent.layout.width)}>
            <Animated.View pointerEvents="none" style={[styles.lens, { backgroundColor: c.dark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.07)' }, lens]} />
            {tabs.map((t, i) => {
              const on = i === lit;
              return (
                <View
                  key={t.path}
                  accessible
                  accessibilityRole="tab"
                  accessibilityState={{ selected: i === active }}
                  accessibilityLabel={t.label}
                  onAccessibilityTap={() => go(i)}
                  style={styles.tab}>
                  <Icon name={on ? t.iconOn : t.icon} size={22} color={on ? 'text' : 'textTertiary'} />
                  <Text variant="meta" color={on ? 'text' : 'textTertiary'} numberOfLines={1} style={styles.label}>{t.label}</Text>
                </View>
              );
            })}
          </View>
        </GlassView>
      </GestureDetector>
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

/** O espaço entre a borda da cápsula e os separadores. */
const PAD = 5;

// Na web a sombra e o brilho são CSS; no iOS, a sombra nativa.
const shadow = Platform.select({ web: { boxShadow: '0 10px 30px rgba(0,0,0,0.35)' } as object, default: { shadowColor: '#000', shadowOpacity: 0.35, shadowRadius: 20, shadowOffset: { width: 0, height: 8 } } });
const glow = Platform.select({ web: { boxShadow: `0 0 26px ${hue.green}73, inset 0 1px 0 rgba(255,255,255,0.25)` } as object, default: { shadowColor: hue.green, shadowOpacity: 0.5, shadowRadius: 16, shadowOffset: { width: 0, height: 0 } } });

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: space[4], right: space[4], flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  pill: { flex: 1, marginRight: space[3], padding: PAD, borderRadius: radius.full, borderWidth: StyleSheet.hairlineWidth },
  track: { flexDirection: 'row' },
  lens: { position: 'absolute', top: 0, bottom: 0, left: 0, borderRadius: radius.full },
  tab: { flex: 1, height: 54, alignItems: 'center', justifyContent: 'center', gap: 2 },
  label: { fontSize: 10.5, lineHeight: 13, fontWeight: '500' },
  add: { width: 60, height: 60, borderRadius: 30 },
  addHit: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
