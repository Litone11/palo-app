import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps } from 'react';

import { useColors } from '@/theme/theme';

import type { ColorName } from './Text';

export type IconName = ComponentProps<typeof Ionicons>['name'];

/** `tint` é para cores que não são da paleta — a cor de uma pasta. */
export function Icon({ name, size = 18, color = 'textSecondary', tint }: { name: IconName; size?: number; color?: ColorName; tint?: string }) {
  const c = useColors();
  return <Ionicons name={name} size={size} color={tint ?? c[color]} />;
}
