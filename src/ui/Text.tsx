import { Text as RNText, type TextProps } from 'react-native';

import { type, type Colors, type TypeStyle } from '@/theme/tokens';
import { useColors } from '@/theme/theme';

export type ColorName = Exclude<keyof Colors, 'dark'>;

/**
 * O texto acompanha o tamanho de letra do sistema (texto dinâmico), até ao
 * dobro: daí para cima as linhas de 44 pt deixam de caber.
 */
export const MAX_FONT_SCALE = 2;

export function Text({
  variant = 'row',
  color = 'text',
  style,
  ...props
}: TextProps & { variant?: TypeStyle; color?: ColorName }) {
  const c = useColors();
  return <RNText maxFontSizeMultiplier={MAX_FONT_SCALE} {...props} style={[type[variant], { color: c[color] }, style]} />;
}
