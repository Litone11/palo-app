import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';

import { radius } from '@/theme/tokens';
import { useColors } from '@/theme/theme';

type State = { pressed: boolean; hovered?: boolean };

/**
 * A base de tudo o que se carrega: um fundo discreto ao passar o rato e um
 * pouco mais forte ao carregar. Nunca bordas, nunca sombras.
 */
export function Touchable({
  style,
  selected,
  rounded = radius.md,
  ...props
}: Omit<PressableProps, 'style'> & { style?: StyleProp<ViewStyle>; selected?: boolean; rounded?: number }) {
  const c = useColors();
  return (
    <Pressable
      {...props}
      style={(state) => {
        const { pressed, hovered } = state as State;
        const bg = selected ? c.selected : pressed ? c.pressed : hovered ? c.hover : 'transparent';
        return [{ borderRadius: rounded, backgroundColor: bg }, style];
      }}
    />
  );
}
