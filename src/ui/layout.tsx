import { router } from 'expo-router';
import { Children, type ReactNode } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { layout, radius, space } from '@/theme/tokens';
import { useColors, useDense } from '@/theme/theme';

import { Icon, type IconName } from './Icon';
import { Text } from './Text';
import { Touchable } from './Touchable';
import { Field, Separator } from './controls';

export const useIsWide = () => useWindowDimensions().width >= layout.wideBreakpoint;

/**
 * Uma página: o título grande com o ícone e, à direita, as ações. Nos ecrãs
 * largos o título é o de 24 do Juice, e o subtítulo vai para a ponta direita
 * quando não há ações (como a data na saudação); havendo ações, fica por baixo.
 */
export function Page({
  title,
  icon,
  subtitle,
  actions,
  back,
  children,
  width = layout.readingWidth,
  scroll = true,
  editTitle,
  root,
  indent = 36,
}: {
  title: string;
  /** Para títulos que se editam no sítio (nome de um projeto). */
  editTitle?: { onChange: (v: string) => void; placeholder: string; autoFocus?: boolean };
  /** O símbolo à esquerda do título: o ícone da lista, ou o círculo de um projeto. */
  icon?: ReactNode;
  subtitle?: string;
  actions?: ReactNode;
  back?: { label: string; onPress: () => void };
  children: ReactNode;
  width?: number;
  scroll?: boolean;
  /** O ecrã de entrada do telemóvel: o único sem botão de voltar. */
  root?: boolean;
  /** Onde começa o título, para o subtítulo alinhar com ele. */
  indent?: number;
}) {
  const c = useColors();
  const wide = useIsWide();
  const insets = useSafeAreaInsets();
  const inset = wide ? layout.pageInsetWide : layout.pageInsetPhone;
  // No telemóvel, fora dos separadores, cada ecrã foi empurrado por cima de
  // outro, por isso tem sempre por onde voltar.
  const backTo = back ?? (wide || root ? undefined : { label: 'Voltar', onPress: () => (router.canGoBack() ? router.back() : router.replace('/')) });
  const column: ViewStyle = { width: '100%', maxWidth: width + inset * 2, paddingHorizontal: inset, alignSelf: 'center' };
  const subtitleRight = wide && !actions && !!subtitle;

  const header = (
    <View style={[column, { paddingTop: wide ? 40 : insets.top + (backTo ? space[1] : space[4]), paddingBottom: wide ? 26 : space[6] }]}>
      {backTo && (
        <Touchable onPress={backTo.onPress} rounded={6} style={[styles.back, !wide && styles.backPhone]} accessibilityRole="button" accessibilityLabel={`Voltar a ${backTo.label}`}>
          <Icon name="chevron-back" size={wide ? 16 : 20} color="accentText" />
          <Text variant="control" color="accentText">{backTo.label}</Text>
        </Touchable>
      )}
      <View style={styles.titleRow}>
        {icon}
        {editTitle ? (
          // No telemóvel um nome comprido parte em duas linhas, em vez de ficar cortado.
          <Field bare variant="largeTitle" value={title} onChangeText={(v) => editTitle.onChange(v.replace(/\s*\n+\s*/g, ' '))} placeholder={editTitle.placeholder} autoFocus={editTitle.autoFocus} multiline={!wide} submitBehavior="blurAndSubmit" style={{ flex: 1, minWidth: 0 }} />
        ) : (
          <Text variant="largeTitle" numberOfLines={2} style={{ flex: 1 }} accessibilityRole="header">{title}</Text>
        )}
        {subtitleRight ? <Text variant="meta" color="textTertiary" numberOfLines={1} style={{ flexShrink: 1, fontSize: 12.5 }}>{subtitle}</Text> : null}
        {actions ? <View style={styles.actions}>{actions}</View> : null}
      </View>
      {subtitle && !subtitleRight ? (
        <Text variant="meta" color="textTertiary" style={{ marginTop: space[1], marginLeft: icon ? indent : 0 }}>{subtitle}</Text>
      ) : null}
    </View>
  );
  const body = <View style={column}>{children}</View>;

  // Sem scroll, o conteúdo enche o resto da altura (o calendário).
  if (!scroll) {
    return (
      <View style={{ flex: 1, backgroundColor: c.bg }}>
        {header}
        <View style={[column, { flex: 1, minHeight: 0, paddingBottom: wide ? space[6] : insets.bottom + space[4] }]}>{children}</View>
      </View>
    );
  }
  return (
    <ScrollView style={{ flex: 1, backgroundColor: c.bg }} contentContainerStyle={{ paddingBottom: wide ? 40 : 160 }} keyboardShouldPersistTaps="handled">
      {header}
      {body}
    </ScrollView>
  );
}

/** O ícone de uma lista, à esquerda do título: em contorno e cinzento, como os da sidebar. */
export function TitleIcon({ name }: { name: IconName }) {
  return (
    <View style={{ width: 28, alignItems: 'center' }}>
      <Icon name={name} size={24} color="textSecondary" />
    </View>
  );
}

/**
 * O cabeçalho de uma secção dentro de uma lista: o nome a cheio e uma linha
 * fina por baixo. É a única linha que a app desenha numa lista.
 */
export function SectionHeader({ title, trailing, color = 'text', style }: { title: string; trailing?: ReactNode; color?: 'text' | 'accentText' | 'textSecondary'; style?: StyleProp<ViewStyle> }) {
  const wide = useIsWide();
  return (
    <View style={[{ marginTop: wide ? space[8] : space[6], marginBottom: wide ? 0 : space[2] }, style]}>
      <View style={styles.sectionRow}>
        {/* No telemóvel, um rótulo pequeno e discreto: as tarefas é que contam. */}
        <Text variant="headline" color={wide || color !== 'text' ? color : 'textSecondary'} style={[{ flex: 1 }, !wide && styles.sectionPhone]} numberOfLines={1} accessibilityRole="header">{title}</Text>
        {trailing}
      </View>
      {wide && <Separator />}
    </View>
  );
}

/**
 * Um cartão de cantos redondos com linhas lá dentro, separadas por um fio
 * (como nas Definições do iPhone). Só no telemóvel; nos ecrãs largos as
 * linhas ficam como estão. `inset` diz onde começa o fio (depois do ícone).
 */
export function Card({ children, inset = 0, pad = true, style }: { children: ReactNode; inset?: number; pad?: boolean; style?: StyleProp<ViewStyle> }) {
  const c = useColors();
  const wide = useIsWide();
  if (wide) return <>{children}</>;
  const rows = Children.toArray(children);
  return (
    <View style={[styles.card, { backgroundColor: c.card }, pad && styles.cardPad, style]}>
      {rows.map((row, i) => (
        <View key={i}>
          {i > 0 && <View style={[styles.cardRule, { backgroundColor: c.rowLine, marginLeft: inset }]} />}
          {row}
        </View>
      ))}
    </View>
  );
}

/** Uma linha genérica de lista: algo à esquerda, o texto, algo à direita. */
export function ListRow({
  leading,
  title,
  detail,
  trailing,
  onPress,
  selected,
  muted,
}: {
  leading?: ReactNode;
  title: string;
  detail?: string;
  trailing?: ReactNode;
  onPress?: () => void;
  selected?: boolean;
  muted?: boolean;
}) {
  const c = useColors();
  const dense = useDense();
  return (
    <Touchable onPress={onPress} selected={selected} rounded={0} style={[styles.row, dense && styles.rowDense, { borderBottomColor: c.rowLine }]} accessibilityRole={onPress ? 'button' : undefined}>
      {leading}
      <View style={{ flex: 1 }}>
        <Text variant="row" color={muted ? 'textTertiary' : 'text'} numberOfLines={1}>{title}</Text>
        {detail ? <Text variant="meta" color="textTertiary" numberOfLines={1}>{detail}</Text> : null}
      </View>
      {trailing}
    </Touchable>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.lg, overflow: 'hidden' },
  cardPad: { paddingHorizontal: space[4] },
  cardRule: { height: StyleSheet.hairlineWidth },
  sectionPhone: { fontSize: 13, lineHeight: 18, fontWeight: '500', letterSpacing: 0.2, paddingHorizontal: 4, marginBottom: 2 },
  back: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', marginLeft: -8, paddingRight: 8, height: 32, marginBottom: space[2] },
  backPhone: { height: 44, marginBottom: 0 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  actions: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  // Como o cabeçalho de secção do Juice: o nome, e por baixo o fio que abre a lista.
  sectionRow: { flexDirection: 'row', alignItems: 'center', minHeight: 24, paddingBottom: 10, gap: space[2] },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[3], minHeight: layout.rowHeight, paddingHorizontal: space[1], borderBottomWidth: StyleSheet.hairlineWidth },
  rowDense: { minHeight: 36, gap: 10 },
});
