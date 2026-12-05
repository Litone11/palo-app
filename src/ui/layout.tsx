import { router } from 'expo-router';
import { createContext, useContext, type ReactNode } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { layout, space } from '@/theme/tokens';
import { useColors, useDense } from '@/theme/theme';

import { Icon, type IconName } from './Icon';
import { Text } from './Text';
import { Touchable } from './Touchable';
import { Field, Separator } from './controls';

export const useIsWide = () => useWindowDimensions().width >= layout.wideBreakpoint;

/** Onde um `TitleIcon` está a ser desenhado: ao lado do título ou na barra de topo. */
const IconPlace = createContext<'title' | 'crumb'>('title');

/**
 * A barra de topo dos ecrãs largos, como no Juice: o ícone e o nome da página
 * à esquerda, as ações à direita, um tom abaixo do conteúdo e um fio por baixo.
 */
export function TopBar({ title, icon, actions }: { title: string; icon?: ReactNode; actions?: ReactNode }) {
  const c = useColors();
  return (
    <View style={[styles.topbar, { backgroundColor: c.titlebar, borderBottomColor: c.border }]}>
      <View style={styles.crumb}>
        {icon ? <IconPlace.Provider value="crumb">{icon}</IconPlace.Provider> : null}
        <Text variant="crumb" numberOfLines={1} style={{ flexShrink: 1 }} accessibilityRole="header">{title || 'Sem nome'}</Text>
      </View>
      {actions ? <View style={styles.topActions}>{actions}</View> : null}
    </View>
  );
}

/**
 * Uma página. Nos ecrãs largos: a barra de topo com o nome e as ações, e por
 * baixo o título de 24 com o subtítulo alinhado à direita, como a saudação do
 * Painel. No telemóvel: o título grande com o ícone, e as ações ao lado.
 */
export function Page({
  title,
  crumb,
  icon,
  crumbIcon,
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
  /** O nome na barra de topo, quando não é o título (o Painel diz "Bom dia" por baixo de "Painel"). */
  crumb?: string;
  /** Para títulos que se editam no sítio (nome de um projeto). */
  editTitle?: { onChange: (v: string) => void; placeholder: string; autoFocus?: boolean };
  /** O símbolo da página: na barra de topo nos ecrãs largos, à esquerda do título no telemóvel. */
  icon?: ReactNode;
  /**
   * Quando o `icon` é um botão (o círculo que conclui um projeto), a barra de
   * topo leva este, pequeno, e o `icon` fica ao lado do título também no largo.
   */
  crumbIcon?: ReactNode;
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
  const titleIcon = wide ? (crumbIcon ? icon : null) : icon;

  const heading = editTitle ? (
    <Field bare variant="largeTitle" value={title} onChangeText={editTitle.onChange} placeholder={editTitle.placeholder} autoFocus={editTitle.autoFocus} style={{ flex: 1 }} />
  ) : (
    <Text variant="largeTitle" numberOfLines={2} style={{ flex: wide ? undefined : 1, flexShrink: 1 }} accessibilityRole={wide ? undefined : 'header'}>{title}</Text>
  );

  const header = (
    <View style={[column, { paddingTop: wide ? 28 : insets.top + space[4], paddingBottom: wide ? 26 : space[6] }]}>
      {backTo && (
        <Touchable onPress={backTo.onPress} rounded={6} style={styles.back} accessibilityRole="button" accessibilityLabel={`Voltar a ${backTo.label}`}>
          <Icon name="chevron-back" size={wide ? 16 : 20} color="accentText" />
          <Text variant="control" color="accentText">{backTo.label}</Text>
        </Touchable>
      )}
      {wide ? (
        <View style={styles.greetingRow}>
          <View style={[styles.titleRow, { flex: 1 }]}>
            {titleIcon}
            {heading}
          </View>
          {subtitle ? <Text variant="meta" color="textTertiary" numberOfLines={1} style={{ flexShrink: 1, fontSize: 12.5 }}>{subtitle}</Text> : null}
        </View>
      ) : (
        <>
          <View style={styles.titleRow}>
            {titleIcon}
            {heading}
            {actions ? <View style={styles.actions}>{actions}</View> : null}
          </View>
          {subtitle ? (
            <Text variant="meta" color="textTertiary" style={{ marginTop: space[1], marginLeft: titleIcon ? 36 : 0 }}>{subtitle}</Text>
          ) : null}
        </>
      )}
    </View>
  );
  const topbar = wide ? <TopBar title={crumb ?? title} icon={crumbIcon ?? icon} actions={actions} /> : null;
  const body = <View style={column}>{children}</View>;

  // Sem scroll, o conteúdo enche o resto da altura (o calendário).
  if (!scroll) {
    return (
      <View style={{ flex: 1, backgroundColor: c.bg }}>
        {topbar}
        {header}
        <View style={[column, { flex: 1, minHeight: 0, paddingBottom: wide ? space[6] : insets.bottom + space[4] }]}>{children}</View>
      </View>
    );
  }
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      {topbar}
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: wide ? 40 : 160 }} keyboardShouldPersistTaps="handled">
        {header}
        {body}
      </ScrollView>
    </View>
  );
}

/**
 * O ícone de uma lista. Ao lado do título é grande, em contorno e cinzento;
 * na barra de topo é pequeno e azul, como o do Juice.
 */
export function TitleIcon({ name }: { name: IconName }) {
  const place = useContext(IconPlace);
  if (place === 'crumb') return <Icon name={name} size={14} color="accentText" />;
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
    <View style={[{ marginTop: space[8], marginBottom: 0 }, style]}>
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
  back: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', marginLeft: -8, paddingRight: 8, height: 32, marginBottom: space[2] },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  actions: { flexDirection: 'row', alignItems: 'center', gap: space[1] },
  // Como o cabeçalho de secção do Juice: o nome, e por baixo o fio que abre a lista.
  sectionRow: { flexDirection: 'row', alignItems: 'center', minHeight: 24, paddingBottom: 10, gap: space[2] },
  topbar: { height: layout.topbarHeight, paddingHorizontal: 24, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[4], borderBottomWidth: 1 },
  crumb: { flexDirection: 'row', alignItems: 'center', gap: space[2], flexShrink: 1 },
  topActions: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  greetingRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: space[4] },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[3], minHeight: layout.rowHeight, paddingHorizontal: space[1], borderBottomWidth: StyleSheet.hairlineWidth },
  rowDense: { minHeight: 36, gap: 10 },
});
