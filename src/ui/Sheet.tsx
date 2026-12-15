import { useEffect, useState, type ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';

import { spring, timing } from '@/theme/motion';
import { elevation, radius, space } from '@/theme/tokens';
import { useColors } from '@/theme/theme';

const EXIT_MS = 180;

/**
 * Uma janela por cima de tudo, ao centro.
 * Fica montada enquanto a animação de saída corre, para não desaparecer de
 * repente quando se fecha.
 */
export function Sheet({ open, onClose, children, width = 520 }: { open: boolean; onClose: () => void; children: ReactNode; width?: number }) {
  const c = useColors();
  const [mounted, setMounted] = useState(open);
  const progress = useSharedValue(0);
  if (open && !mounted) setMounted(true);

  useEffect(() => {
    if (open) {
      progress.set(withSpring(1, spring.gentle));
      return;
    }
    progress.set(withTiming(0, { ...timing.fast, duration: EXIT_MS }));
    const t = setTimeout(() => setMounted(false), EXIT_MS);
    return () => clearTimeout(t);
  }, [open, progress]);

  const backdrop = useAnimatedStyle(() => ({ opacity: progress.get() }));
  const panel = useAnimatedStyle(() => {
    const p = progress.get();
    return { opacity: p, transform: [{ scale: 0.96 + 0.04 * p }] };
  });

  if (!mounted) return null;
  return (
    <Modal visible transparent animationType="none" onRequestClose={onClose} statusBarTranslucent>
      <View style={[styles.fill, styles.center]}>
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: c.scrim }, backdrop]}>
          <Pressable style={styles.fill} onPress={onClose} accessibilityLabel="Fechar" />
        </Animated.View>
        <Animated.View
          style={[
            styles.panel,
            { backgroundColor: c.raised, ...elevation(3, c) },
            { width: '100%', maxWidth: width, maxHeight: '86%', borderRadius: radius.xl },
            panel,
          ]}>
          {children}
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  center: { alignItems: 'center', justifyContent: 'center', padding: space[6] },
  panel: { overflow: 'hidden' },
});
