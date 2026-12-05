import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { layout, space } from '@/theme/tokens';
import { useColors } from '@/theme/theme';

import { Icon, type IconName } from './Icon';
import { Text } from './Text';
import { Touchable } from './Touchable';
import { Field, Separator } from './controls';

export const useIsWide = () => useWindowDimensions().width >= layout.wideBreakpoint;

/**
 * Uma página: título grande, e por baixo o conteúdo assente diretamente no
 * fundo. Sem cartões — o que separa as coisas é o espaço e a tipografia.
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
}) {
  const c = useColors();
  const wide = useIsWide();
  const insets = useSafeAreaInsets();
  const inset = wide ? layout.pageInsetWide : layout.pageInsetPhone;
  // No telemóvel cada ecrã foi empurrado por cima da lista de entrada, por isso
  // tem sempre por onde voltar.
  const backTo = back ?? (wide || root ? undefined : { label: 'Listas', onPress: () => (router.canGoBack() ? router.back() : router.replace('/')) });
  const column: ViewStyle = { width: '100%', maxWidth: width + inset * 2, paddingHorizontal: inset, alignSelf: 'center' };

  const header = (
    <View style={[column, { paddingTop: wide ? space[12] : insets.top + space[4], paddingBottom: space[6] }]}>
      {backTo && (
        <Touchable onPress={backTo.onPress} rounded={6} style={styles.back} accessibilityRole="button" accessibilityLabel={`Voltar a ${backTo.label}`}>
          <Icon name="chevron-back" size={20} color="accentText" />
          <Text variant="control" color="accentText">{backTo.label}</Text>
        </Touchable>
      )}
      <View style={styles.titleRow}>
        {icon}
        {editTitle ? (
          <Field bare variant="largeTitle" value={title} onChangeText={editTitle.onChange} placeholder={editTitle.placeholder} autoFocus={editTitle.autoFocus} style={{ flex: 1 }} />
        ) : (
          <Text variant="largeTitle" numberOfLines={2} style={{ flex: 1 }} accessibilityRole="header">{title}</Text>
        )}
        {actions ? <View style={styles.actions}>{actions}</View> : null}
      </View>
      {subtitle ? (
        <Text variant="meta" color="textTertiary" style={{ marginTop: space[1], marginLeft: icon ? 36 : 0 }}>{subtitle}</Text>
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
    <ScrollView style={{ flex: 1, backgroundColor: c.bg }} contentContainerStyle={{ paddingBottom: 160 }} keyboardShouldPersistTaps="handled">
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
  return (
    <View style={[{ marginTop: space[8], marginBottom: space[1] }, style]}>
      <View style={styles.sectionRow}>
        <Text variant="headline" color={color} style={{ flex: 1 }} numberOfLines={1} accessibilityRole="header">{title}</Text>
        {trailing}
      </View>
      <Separator />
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
  return (
    <Touchable onPress={onPress} selected={selected} style={styles.row} accessibilityRole={onPress ? 'button' : undefined}>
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
  back: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', marginLeft: -8, paddingRight: 8, height: 32, marginBottom: space[2] },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  actions: { flexDirection: 'row', alignItems: 'center', gap: space[1] },
  sectionRow: { flexDirection: 'row', alignItems: 'center', minHeight: 28, paddingBottom: space[1], gap: space[2] },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[3], minHeight: layout.rowHeight, paddingHorizontal: space[2] },
});
