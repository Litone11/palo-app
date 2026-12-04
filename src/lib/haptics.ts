import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

/**
 * Vibração curta nos momentos que contam: concluir, largar um arrasto, apagar.
 * Na web não há motor de vibração, por isso não faz nada.
 */
export function haptic(kind: 'tap' | 'drop' | 'destructive' | 'select') {
  if (Platform.OS === 'web') return;
  const run =
    kind === 'destructive'
      ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)
      : kind === 'select'
        ? Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)
        : kind === 'drop'
          ? Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft)
          : Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  run.catch(() => {});
}
