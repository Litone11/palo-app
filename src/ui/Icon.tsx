import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps } from 'react';

import { useColors } from '@/theme/theme';

import type { ColorName } from './Text';

export type IconName = ComponentProps<typeof Ionicons>['name'];

export function Icon({ name, size = 18, color = 'textSecondary' }: { name: IconName; size?: number; color?: ColorName }) {
  const c = useColors();
  return <Ionicons name={name} size={size} color={c[color]} />;
}
