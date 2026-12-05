import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Platform, Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { elevation, layout, radius, space } from '@/theme/tokens';
import { spring } from '@/theme/motion';
import { useColors } from '@/theme/theme';

import { Text } from './Text';

type Toast = { id: number; message: string; action?: { label: string; onPress: () => void } };
type Show = (message: string, action?: Toast['action']) => void;

const ToastContext = createContext<Show>(() => {});
export const useToast = () => useContext(ToastContext);

const DURATION = 5000;

/**
 * A pílula em baixo que confirma uma ação e oferece desfazê-la. É o que deixa
 * apagar sem perguntar "tens a certeza?": o erro custa um toque.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const [toast, setToast] = useState<Toast | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const counter = useRef(0);

  const show = useCallback<Show>((message, action) => {
    counter.current += 1;
    setToast({ id: counter.current, message, action });
    AccessibilityInfo.announceForAccessibility(action ? `${message}. ${action.label} disponível.` : message);
  }, []);

  // ⌘Z (Ctrl+Z no Windows) faz o mesmo que tocar em "Desfazer", enquanto a
  // pílula estiver à vista. Num campo de texto, fica o desfazer do próprio campo.
  useEffect(() => {
    if (Platform.OS !== 'web' || !toast?.action) return;
    const action = toast.action;
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'z' || e.shiftKey || !(e.metaKey || e.ctrlKey)) return;
      const el = document.activeElement;
      if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || (el instanceof HTMLElement && el.isContentEditable)) return;
      e.preventDefault();
      action.onPress();
      setToast(null);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [toast]);

  useEffect(() => {
    if (!toast) return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(null), DURATION);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [toast]);

  return (
    <ToastContext.Provider value={show}>
      {children}
      <View pointerEvents="box-none" style={[styles.host, { bottom: insets.bottom + (Platform.OS === 'web' ? space[6] : 88) }]}>
        {toast && (
          <Animated.View key={toast.id} entering={FadeInDown.springify().damping(spring.standard.damping).stiffness(spring.standard.stiffness).mass(spring.standard.mass)} exiting={FadeOutDown.duration(160)} accessibilityLiveRegion="polite" style={[styles.toast, { backgroundColor: c.dark ? c.raised : '#1F1F23', ...elevation(3, c) }]}>
            <Text variant="control" style={{ color: '#F4F4F5' }}>{toast.message}</Text>
            {toast.action && (
              <Pressable
                onPress={() => {
                  toast.action!.onPress();
                  setToast(null);
                }}
                hitSlop={8}
                accessibilityRole="button">
                <Text variant="control" style={{ color: '#9DAEF8' }}>{toast.action.label}</Text>
              </Pressable>
            )}
          </Animated.View>
        )}
      </View>
    </ToastContext.Provider>
  );
}

const styles = StyleSheet.create({
  host: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  toast: { flexDirection: 'row', alignItems: 'center', gap: space[4], paddingHorizontal: space[5], height: 44, borderRadius: radius.full, maxWidth: layout.readingWidth },
});
