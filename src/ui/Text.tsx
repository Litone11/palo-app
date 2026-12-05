import { StyleSheet, Text as RNText, type TextProps, type TextStyle } from 'react-native';

import { font, type Colors, type TypeStyle } from '@/theme/tokens';
import { useTheme } from '@/theme/theme';

export type ColorName = Exclude<keyof Colors, 'dark'>;

/**
 * O texto acompanha o tamanho de letra do sistema (texto dinâmico), até ao
 * dobro: daí para cima as linhas de 44 pt deixam de caber.
 */
export const MAX_FONT_SCALE = 2;

const interWeights = new Set(['400', '500', '600', '700']);

export function Text({
  variant = 'row',
  color = 'text',
  style,
  ...props
}: TextProps & { variant?: TypeStyle; color?: ColorName }) {
  const { colors: c, type } = useTheme();
  let resolved: TextProps['style'] = [type[variant], { color: c[color] }, style];
  // A Inter vem num ficheiro por peso: um `fontWeight` dado à mão tem de
  // trocar de ficheiro, senão o sistema finge o negrito (ou ignora-o).
  if (style) {
    const flat = StyleSheet.flatten(resolved) as TextStyle;
    const weight = flat.fontWeight != null ? String(flat.fontWeight) : null;
    if (weight && interWeights.has(weight)) resolved = { ...flat, ...font(weight as '400' | '500' | '600' | '700') };
  }
  return <RNText maxFontSizeMultiplier={MAX_FONT_SCALE} {...props} style={resolved} />;
}
