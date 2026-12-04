import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps, ReactNode } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { radius, space } from '@/theme/palette';
import { useColors } from '@/theme/theme';

export type IconName = ComponentProps<typeof Ionicons>['name'];

/** Ecrãs largos (iPad, Mac, Windows, browser) têm sidebar; os estreitos, barra em baixo. */
export const WIDE = 820;
export const useIsWide = () => useWindowDimensions().width >= WIDE;

type Variant = 'display' | 'title' | 'heading' | 'body' | 'row' | 'label' | 'caption' | 'eyebrow';

const variants: Record<Variant, TextStyle> = {
  display: { fontSize: 28, fontWeight: '700', letterSpacing: -0.6 },
  title: { fontSize: 20, fontWeight: '650' as TextStyle['fontWeight'], letterSpacing: -0.3 },
  heading: { fontSize: 15, fontWeight: '600' },
  body: { fontSize: 15, lineHeight: 22 },
  row: { fontSize: 14.5 },
  label: { fontSize: 13, fontWeight: '500' },
  caption: { fontSize: 12 },
  eyebrow: { fontSize: 11, fontWeight: '600', letterSpacing: 0.8, textTransform: 'uppercase' },
};

type Tone = 'text' | 'textRow' | 'textBody' | 'textSecondary' | 'textMuted' | 'textFaint' | 'accentText' | 'overdue' | 'onAccent' | 'success' | 'warning';

export function T({
  variant = 'body',
  tone = 'text',
  style,
  numberOfLines,
  children,
}: {
  variant?: Variant;
  tone?: Tone;
  style?: StyleProp<TextStyle>;
  numberOfLines?: number;
  children: ReactNode;
}) {
  const c = useColors();
  return (
    <Text numberOfLines={numberOfLines} style={[variants[variant], { color: c[tone] }, style]}>
      {children}
    </Text>
  );
}

/**
 * Um ecrã com cabeçalho e conteúdo a rolar. Nos ecrãs largos o conteúdo fica
 * com largura de leitura, em vez de esticar de ponta a ponta do monitor.
 */
export function Screen({
  title,
  subtitle,
  actions,
  back,
  children,
  scroll = true,
  maxWidth = 980,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  back?: () => void;
  children: ReactNode;
  scroll?: boolean;
  maxWidth?: number;
}) {
  const c = useColors();
  const wide = useIsWide();
  const insets = useSafeAreaInsets();
  const pad = wide ? space.xxl : space.lg;
  const header = (
    <View style={[styles.header, { paddingTop: (wide ? space.xl : insets.top + space.md), paddingHorizontal: pad }]}>
      {back && (
        <Pressable onPress={back} hitSlop={10} style={styles.back} accessibilityLabel="Voltar">
          <Ionicons name="chevron-back" size={22} color={c.accentText} />
          <T variant="label" tone="accentText">Voltar</T>
        </Pressable>
      )}
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <T variant={wide ? 'display' : 'title'} numberOfLines={2} style={!wide && { fontSize: 26, fontWeight: '700' }}>
            {title}
          </T>
          {subtitle ? <T variant="label" tone="textMuted" style={{ marginTop: 2 }}>{subtitle}</T> : null}
        </View>
        {actions ? <View style={styles.actions}>{actions}</View> : null}
      </View>
    </View>
  );
  const body = <View style={[styles.content, { maxWidth, paddingHorizontal: pad }]}>{children}</View>;

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      {scroll ? (
        <ScrollView contentContainerStyle={{ paddingBottom: 120 }} keyboardShouldPersistTaps="handled">
          <View style={[styles.content, { maxWidth, alignSelf: 'center', width: '100%' }]}>{header}</View>
          <View style={{ alignItems: 'center' }}>{body}</View>
        </ScrollView>
      ) : (
        <View style={{ flex: 1 }}>
          <View style={[styles.content, { maxWidth, alignSelf: 'center', width: '100%' }]}>{header}</View>
          <View style={{ flex: 1, alignItems: 'center' }}>{body}</View>
        </View>
      )}
    </View>
  );
}

export function Card({ children, style, padded = true }: { children: ReactNode; style?: StyleProp<ViewStyle>; padded?: boolean }) {
  const c = useColors();
  return (
    <View style={[styles.card, { backgroundColor: c.card, borderColor: c.line }, padded && { padding: space.lg }, style]}>
      {children}
    </View>
  );
}

export function Section({ title, right, children, style }: { title: string; right?: ReactNode; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ marginTop: space.xl }, style]}>
      <View style={styles.sectionHeader}>
        <T variant="eyebrow" tone="textMuted">{title}</T>
        {right}
      </View>
      {children}
    </View>
  );
}

export function IconButton({ icon, onPress, label, tone = 'textSecondary', size = 20 }: { icon: IconName; onPress: () => void; label: string; tone?: Tone; size?: number }) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      accessibilityLabel={label}
      hitSlop={8}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
        styles.iconButton,
        (pressed || hovered) && { backgroundColor: c.iconWell },
      ]}>
      <Ionicons name={icon} size={size} color={c[tone]} />
    </Pressable>
  );
}

export function Button({
  title,
  onPress,
  kind = 'primary',
  icon,
  disabled,
  style,
}: {
  title: string;
  onPress: () => void;
  kind?: 'primary' | 'secondary' | 'danger' | 'ghost';
  icon?: IconName;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const c = useColors();
  const bg = { primary: c.accent, secondary: c.cardRaised, danger: c.overdueSoft, ghost: 'transparent' }[kind];
  const fg = { primary: c.onAccent, secondary: c.text, danger: c.overdue, ghost: c.accentText }[kind];
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: bg, opacity: disabled ? 0.5 : pressed ? 0.8 : 1 },
        kind === 'secondary' && { borderWidth: StyleSheet.hairlineWidth, borderColor: c.lineStrong },
        style,
      ]}>
      {icon && <Ionicons name={icon} size={16} color={fg} />}
      <Text style={{ color: fg, fontSize: 14, fontWeight: '600' }}>{title}</Text>
    </Pressable>
  );
}

export function Field(props: TextInputProps & { style?: StyleProp<TextStyle> }) {
  const c = useColors();
  return (
    <TextInput
      placeholderTextColor={c.textFaint}
      {...props}
      style={[
        styles.field,
        { backgroundColor: c.field, borderColor: c.line, color: c.text },
        Platform.OS === 'web' && ({ outlineStyle: 'none' } as unknown as TextStyle),
        props.style,
      ]}
    />
  );
}

export function Chip({ label, active, onPress, color, icon }: { label: string; active?: boolean; onPress: () => void; color?: string; icon?: IconName }) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      style={[
        styles.chip,
        { borderColor: active ? c.accent : c.line, backgroundColor: active ? c.accentSoft : c.cardRaised },
      ]}>
      {color && <View style={[styles.dot, { backgroundColor: color }]} />}
      {icon && <Ionicons name={icon} size={13} color={active ? c.accentText : c.textMuted} />}
      <Text style={{ color: active ? c.accentText : c.textSecondary, fontSize: 13, fontWeight: '500' }}>{label}</Text>
    </Pressable>
  );
}

export function Empty({ icon, title, message }: { icon: IconName; title: string; message?: string }) {
  const c = useColors();
  return (
    <View style={styles.empty}>
      <Ionicons name={icon} size={28} color={c.textFaint} />
      <T variant="heading" tone="textSecondary" style={{ marginTop: space.sm }}>{title}</T>
      {message ? <T variant="label" tone="textMuted" style={{ textAlign: 'center', marginTop: 4 }}>{message}</T> : null}
    </View>
  );
}

export function ProgressBar({ value, color }: { value: number; color?: string }) {
  const c = useColors();
  return (
    <View style={[styles.track, { backgroundColor: c.track }]}>
      <View style={{ width: `${Math.round(Math.max(0, Math.min(1, value)) * 100)}%`, height: '100%', backgroundColor: color ?? c.accent, borderRadius: 3 }} />
    </View>
  );
}

export const Dot = ({ color, size = 8 }: { color: string; size?: number }) => (
  <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color }} />
);

const styles = StyleSheet.create({
  header: { paddingBottom: space.md, width: '100%' },
  headerRow: { flexDirection: 'row', alignItems: 'flex-end', gap: space.md },
  actions: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  back: { flexDirection: 'row', alignItems: 'center', marginBottom: space.sm, marginLeft: -6, alignSelf: 'flex-start' },
  content: { width: '100%' },
  card: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: space.sm, minHeight: 24 },
  iconButton: { width: 34, height: 34, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  button: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 14, height: 36, borderRadius: radius.md },
  field: { borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.md, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, height: 30, borderRadius: 15, borderWidth: StyleSheet.hairlineWidth },
  dot: { width: 8, height: 8, borderRadius: 4 },
  empty: { alignItems: 'center', paddingVertical: space.xxl, paddingHorizontal: space.lg },
  track: { height: 6, borderRadius: 3, overflow: 'hidden' },
});
