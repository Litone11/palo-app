import type { ComponentRef, ReactNode, Ref } from 'react';
import { Platform, Pressable, StyleSheet, TextInput, useWindowDimensions, View, type GestureResponderEvent, type StyleProp, type TextInputProps, type TextStyle, type ViewStyle } from 'react-native';

import { layout, radius, space, type TypeStyle } from '@/theme/tokens';
import { useColors, useType } from '@/theme/theme';

import { Icon, type IconName } from './Icon';
import { Text, type ColorName } from './Text';
import { Touchable } from './Touchable';

/** No telemóvel os controlos crescem para o polegar (a importação de `useIsWide` daria um ciclo com layout.tsx). */
const usePhone = () => useWindowDimensions().width < layout.wideBreakpoint;

export function IconButton({
  icon,
  label,
  onPress,
  color = 'textSecondary',
  size = 18,
}: {
  icon: IconName;
  label: string;
  onPress: (e: GestureResponderEvent) => void;
  color?: ColorName;
  size?: number;
}) {
  const phone = usePhone();
  return (
    <Touchable onPress={onPress} accessibilityLabel={label} accessibilityRole="button" hitSlop={6} rounded={radius.sm} style={[styles.iconButton, phone && styles.iconButtonPhone]}>
      <Icon name={icon} size={size} color={color} />
    </Touchable>
  );
}

/**
 * Os botões do Juice: o principal (azul cheio, um por ecrã no máximo), o
 * secundário (fundo discreto com contorno), o discreto (um chip cinzento), o
 * simples (texto azul, sem caixa) e o destrutivo.
 */
export function Button({
  title,
  onPress,
  kind = 'plain',
  icon,
  disabled,
  style,
}: {
  title: string;
  onPress: (e: GestureResponderEvent) => void;
  kind?: 'primary' | 'plain' | 'destructive' | 'secondary' | 'subtle';
  icon?: IconName;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const c = useColors();
  const phone = usePhone();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      style={(state) => {
        const { pressed, hovered } = state as { pressed: boolean; hovered?: boolean };
        const on = pressed || hovered;
        const look: ViewStyle =
          kind === 'primary'
            ? { backgroundColor: on ? c.accentHover : c.accent }
            : kind === 'secondary'
              ? { backgroundColor: on ? c.well : c.surface, borderColor: c.border, borderWidth: 1 }
              : kind === 'subtle'
                ? { backgroundColor: on ? c.chipHover : c.chip }
                : { backgroundColor: pressed ? c.pressed : hovered ? c.hover : 'transparent' };
        return [styles.button, phone && styles.buttonPhone, look, { opacity: disabled ? 0.4 : 1 }, pressed && { transform: [{ scale: 0.98 }] }, style];
      }}>
      {(state) => {
        const hovered = (state as { hovered?: boolean }).hovered || state.pressed;
        const fg: ColorName =
          kind === 'primary' ? 'onAccent' : kind === 'destructive' ? 'danger' : kind === 'secondary' ? (hovered ? 'text' : 'textSecondary') : kind === 'subtle' ? 'text' : 'accentText';
        return (
          <>
            {icon && <Icon name={icon} size={14} color={fg} />}
            <Text variant="control" color={fg}>{title}</Text>
          </>
        );
      }}
    </Pressable>
  );
}

/**
 * Um campo de texto. O "bare" não tem caixa nenhuma: é o que se usa para
 * editar no sítio (títulos, notas), onde uma caixa denunciava um formulário.
 */
export function Field({ bare, variant = 'row', style, ...props }: TextInputProps & { bare?: boolean; variant?: TypeStyle; ref?: Ref<ComponentRef<typeof TextInput>> }) {
  const c = useColors();
  const type = useType();
  return (
    <TextInput
      placeholderTextColor={c.textQuaternary}
      maxFontSizeMultiplier={2}
      {...props}
      style={[
        type[variant],
        { color: c.text },
        bare ? styles.bare : [styles.field, { backgroundColor: c.surface, borderColor: c.border }],
        Platform.OS === 'web' && (noOutline as TextStyle),
        style,
      ]}
    />
  );
}

const noOutline = { outlineStyle: 'none' } as unknown;

/** Um botão com texto e ícone que parece metadado até se passar por cima: "Quando", "Pasta". */
export function Pill({ icon, label, onPress, active, color = 'textSecondary' }: { icon?: IconName; label: string; onPress: (e: GestureResponderEvent) => void; active?: boolean; color?: ColorName }) {
  const c = useColors();
  return (
    <Touchable onPress={onPress} selected={active} rounded={radius.sm} style={styles.pill} accessibilityRole="button" accessibilityLabel={label || undefined} accessibilityState={{ selected: !!active }}>
      {icon && <Icon name={icon} size={14} color={active ? 'accentText' : color} />}
      {label ? <Text variant="meta" color={active ? 'accentText' : color} style={!active && { color: c[color] }}>{label}</Text> : null}
    </Touchable>
  );
}

type Hover = { pressed: boolean; hovered?: boolean };
const smooth = Platform.OS === 'web' ? ({ transitionProperty: 'background-color, border-color', transitionDuration: '140ms' } as object) : null;

/**
 * Um botão da barra de uma tarefa aberta ("Quando", "Repetir", "Área"): um
 * chip discreto que acende a azul quando tem valor. `folder` é a pasta da
 * tarefa, sempre a azul.
 */
export function ToolChip({ icon, label, onPress, active, folder }: { icon: IconName; label: string; onPress: (e: GestureResponderEvent) => void; active?: boolean; folder?: boolean }) {
  const c = useColors();
  const phone = usePhone();
  const on = !!active && !folder;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: on }}
      style={(state) => {
        const { hovered, pressed } = state as Hover;
        const hot = hovered || pressed;
        const bg = folder ? (hot ? c.folderChipHover : c.folderChip) : on ? c.chipOn : hot ? c.chip : c.chipQuiet;
        return [styles.toolChip, phone && styles.toolChipPhone, smooth, { backgroundColor: bg, borderColor: on ? c.chipOnBorder : 'transparent' }];
      }}>
      {(state) => {
        const { hovered, pressed } = state as Hover;
        const hot = hovered || pressed;
        const tone: ColorName = folder ? (hot ? 'folderChipTextHover' : 'folderChipText') : on ? 'chipOnText' : hot ? 'text' : 'textSecondary';
        return (
          <>
            <Icon name={icon} size={phone ? 16 : 13} color={tone} />
            <Text variant="control" color={tone} numberOfLines={1}>{label}</Text>
          </>
        );
      }}
    </Pressable>
  );
}

/** Um botão só com ícone na barra de uma tarefa aberta: o "…" e o apagar. */
export function ToolIconButton({ icon, label, onPress, danger }: { icon: IconName; label: string; onPress: (e: GestureResponderEvent) => void; danger?: boolean }) {
  const c = useColors();
  const phone = usePhone();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={4}
      style={(state) => {
        const { hovered, pressed } = state as Hover;
        return [styles.toolIcon, phone && styles.toolIconPhone, smooth, { backgroundColor: hovered || pressed ? (danger ? c.dangerHover : c.chip) : 'transparent' }];
      }}>
      {(state) => {
        const { hovered, pressed } = state as Hover;
        return <Icon name={icon} size={phone ? 18 : 14} color={hovered || pressed ? (danger ? 'danger' : 'text') : 'textTertiary'} />;
      }}
    </Pressable>
  );
}

/** Uma escolha entre poucas opções, lado a lado. */
export function Segmented<T extends string>({ value, options, onChange, fill }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; /** No telemóvel, ocupa a largura toda. */ fill?: boolean }) {
  const c = useColors();
  const phone = usePhone();
  return (
    <View style={[styles.segmented, phone && styles.segmentedPhone, phone && fill && { alignSelf: 'stretch' }, { backgroundColor: c.surface, borderColor: c.border }]}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable key={o.value} onPress={() => onChange(o.value)} accessibilityRole="button" accessibilityState={{ selected: active }} style={[styles.segment, phone && styles.segmentPhone, phone && fill && { flex: 1 }, active && { backgroundColor: c.chip }]}>
            {({ hovered }: { pressed: boolean; hovered?: boolean }) => (
              <Text variant="control" color={active || hovered ? 'text' : 'textSecondary'}>{o.label}</Text>
            )}
          </Pressable>
        );
      })}
    </View>
  );
}

export function Separator({ inset = 0 }: { inset?: number }) {
  const c = useColors();
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: c.separator, marginLeft: inset }} />;
}

export function Spacer({ size = 4 }: { size?: keyof typeof space }) {
  return <View style={{ height: space[size] }} />;
}

/** O que se vê quando uma lista está vazia: um ícone grande e quase apagado. Nada de frases. */
export function Empty({ icon, label }: { icon: IconName; label?: string }) {
  return (
    <View style={styles.empty}>
      <View style={{ opacity: 0.55 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Icon name={icon} size={56} color="textQuaternary" />
      </View>
      {label ? <Text variant="meta" color="textTertiary">{label}</Text> : null}
    </View>
  );
}

export function Row({ children, gap = 2, style }: { children: ReactNode; gap?: keyof typeof space; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap: space[gap] }, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  iconButton: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  iconButtonPhone: { width: 44, height: 44 },
  button: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 11, minHeight: 28, borderRadius: radius.button },
  buttonPhone: { minHeight: 44, paddingHorizontal: 16 },
  field: { borderRadius: radius.button, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 9, minHeight: 36 },
  bare: { padding: 0, backgroundColor: 'transparent', borderWidth: 0 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 8, height: 26 },
  toolChip: { flexDirection: 'row', alignItems: 'center', gap: 5, height: 26, paddingHorizontal: 9, borderRadius: radius.sm, borderWidth: 1 },
  toolChipPhone: { height: 40, flexShrink: 1, minWidth: 0, paddingHorizontal: 8, marginHorizontal: 2, borderRadius: radius.button },
  toolIconPhone: { width: 40, height: 40 },
  toolIcon: { width: 26, height: 26, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
  // 32 de altura, como os outros controlos; o canto acompanha o das opções lá dentro.
  // Uma caixa de 28 com contorno; o escolhido é uma peça mais clara lá dentro.
  segmented: { flexDirection: 'row', alignItems: 'center', gap: 1, height: 28, borderRadius: radius.button, borderWidth: 1, padding: 2, alignSelf: 'flex-start' },
  segmentedPhone: { height: 40, padding: 3 },
  segmentPhone: { height: 32, paddingHorizontal: 14, alignItems: 'center' },
  segment: { height: 22, justifyContent: 'center', paddingHorizontal: 10, borderRadius: radius.xs },
  empty: { alignItems: 'center', justifyContent: 'center', paddingVertical: 72, gap: space[3] },
});

/** Uma opção dentro de um popover ou menu. */
export function MenuItem({ icon, label, detail, checked, onPress, destructive }: { icon?: IconName; label: string; detail?: string; checked?: boolean; onPress: () => void; destructive?: boolean }) {
  const phone = usePhone();
  return (
    <Touchable onPress={onPress} rounded={radius.sm} style={[menuStyles.item, phone && { minHeight: 44 }]} accessibilityRole="menuitem" accessibilityLabel={detail ? `${label}, ${detail}` : label} accessibilityState={{ checked: !!checked }}>
      {icon ? <Icon name={icon} size={16} color={destructive ? 'danger' : 'textSecondary'} /> : null}
      <Text variant="row" color={destructive ? 'danger' : 'text'} style={{ flex: 1 }} numberOfLines={1}>{label}</Text>
      {detail ? <Text variant="meta" color="textTertiary">{detail}</Text> : null}
      {checked ? <Icon name="checkmark" size={16} color="accentText" /> : null}
    </Touchable>
  );
}

export function Menu({ children }: { children: ReactNode }) {
  return <View style={menuStyles.menu}>{children}</View>;
}

const menuStyles = StyleSheet.create({
  menu: { padding: 6 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 36, paddingHorizontal: 10 },
  swatch: { width: 10, height: 10, borderRadius: 5, marginHorizontal: 3 },
});
