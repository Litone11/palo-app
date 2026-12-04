import { Text as RNText, type TextProps } from 'react-native';

import { type, type Colors, type TypeStyle } from '@/theme/tokens';
import { useColors } from '@/theme/theme';

export type ColorName = Exclude<keyof Colors, 'dark'>;

export function Text({
  variant = 'row',
  color = 'text',
  style,
  ...props
}: TextProps & { variant?: TypeStyle; color?: ColorName }) {
  const c = useColors();
  return <RNText {...props} style={[type[variant], { color: c[color] }, style]} />;
}
