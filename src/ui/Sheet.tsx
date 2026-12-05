import { useEffect, useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { spring, timing } from '@/theme/motion';
import { elevation, layout, radius, space } from '@/theme/tokens';
import { useColors } from '@/theme/theme';

const EXIT_MS = 180;

/**
 * Uma folha: sobe do fundo no telemóvel, aparece ao centro nos ecrãs largos.
 * Fica montada enquanto a animação de saída corre, para não desaparecer de
 * repente quando se fecha.
 */
export function Sheet({ open, onClose, children, width = 520 }: { open: boolean; onClose: () => void; children: ReactNode; width?: number }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const wide = windowWidth >= layout.wideBreakpoint;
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
  // No telemóvel parte de fora do ecrã inteiro, não de uma distância fixa: uma
  // folha alta não pode espreitar no primeiro frame.
  const panel = useAnimatedStyle(() => {
    const p = progress.get();
    return wide ? { opacity: p, transform: [{ scale: 0.96 + 0.04 * p }] } : { transform: [{ translateY: (1 - p) * windowHeight }] };
  });

  if (!mounted) return null;
  return (
    <Modal visible transparent animationType="none" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[styles.fill, wide ? styles.center : styles.bottom]}>
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: c.scrim }, backdrop]}>
          <Pressable style={styles.fill} onPress={onClose} accessibilityLabel="Fechar" />
        </Animated.View>
        <Animated.View
          style={[
            styles.panel,
            { backgroundColor: c.raised, ...elevation(3, c) },
            wide ? { width: '100%', maxWidth: width, maxHeight: '86%', borderRadius: radius.xl } : { maxHeight: '94%', borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, paddingBottom: insets.bottom },
            panel,
          ]}>
          {!wide && <View style={[styles.grabber, { backgroundColor: c.textQuaternary }]} />}
          {children}
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  center: { alignItems: 'center', justifyContent: 'center', padding: space[6] },
  bottom: { justifyContent: 'flex-end' },
  panel: { overflow: 'hidden' },
  grabber: { width: 36, height: 5, borderRadius: 3, alignSelf: 'center', marginTop: space[2], opacity: 0.6 },
});
