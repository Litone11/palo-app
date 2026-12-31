import { useEffectEvent, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Keyboard, Platform, StyleSheet, useWindowDimensions, View, type KeyboardEvent, type ViewInstance, type ViewProps } from 'react-native';
import Animated, { Easing, FadeIn, FadeOut, SlideOutDown, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Press } from './kit';
import { web } from './look';

/** A curva com que o teclado do iPhone sobe. */
const CURVE = Easing.bezier(0.38, 0.7, 0.125, 1);
/** O Android só avisa do teclado depois de ele abrir: a altura da última vez deixa ir logo para o sítio. */
let lastHeight = 0;

type Props = Omit<ViewProps, 'children'> & {
  color: string;
  /** O que se diz de tocar fora, que fecha. */
  label: string;
  onClose: () => void;
  /** Vai abrir o teclado. */
  field?: boolean;
  /** Recebe a altura que há por cima do teclado. */
  children: (room: number) => ReactNode;
};

/**
 * O que sobe do fundo do ecrã: o cartão das tarefas e as folhas de escolhas.
 * É um só movimento, com o ritmo do teclado, e assenta em cima dele. O fundo
 * continua por baixo, para não se ver uma falha entre os dois.
 */
export function Rise({ color, label, onClose, field, children, style, ...rest }: Props) {
  const insets = useSafeAreaInsets();
  const tall = useWindowDimensions().height;
  const [full, setFull] = useState(tall);
  const box = useRef<ViewInstance>(null);
  /** Onde esta caixa acaba no ecrã. */
  const bottom = useRef(tall);
  // Aberto a partir de uma nota, o teclado já está à vista e pode não voltar a avisar.
  const [keyboard, setKeyboard] = useState(() => (Keyboard.isVisible() ? (Keyboard.metrics()?.height ?? 0) : 0));
  /** O mesmo, para quem o lê fora do desenho. */
  const covered = useRef(keyboard);
  /** Onde o teclado começa, ou 0 se não se sabe. */
  const edge = useRef(0);
  const y = useSharedValue(2000);
  const risen = useRef(false);

  const go = (height: number, duration: number) => y.set(withTiming(-Math.max(height, insets.bottom), { duration, easing: CURVE }));
  const cover = (height: number, duration: number) => {
    if (height === covered.current) return;
    covered.current = height;
    if (height) lastHeight = height;
    setKeyboard(height);
    if (risen.current) go(height, duration);
  };
  const onKeyboard = useEffectEvent((e: KeyboardEvent | null) => {
    const end = e?.endCoordinates;
    edge.current = end?.screenY ?? 0;
    // Conta de onde o teclado começa até ao fim da caixa. Com menos animações, o iPhone diz sempre que começa em 0.
    cover(!end ? 0 : end.screenY ? Math.max(0, bottom.current - end.screenY) : end.height, e?.duration || 160);
  });
  // Antes de o campo pedir o teclado, para não perder o primeiro aviso.
  useLayoutEffect(() => {
    if (web) return;
    // O teclado do iPhone muda de altura já aberto (sugestões, emojis): os avisos do fim confirmam onde ficou.
    const moves = Platform.OS === 'ios' ? (['keyboardWillShow', 'keyboardWillChangeFrame', 'keyboardDidShow', 'keyboardDidChangeFrame'] as const) : (['keyboardDidShow'] as const);
    const all = [
      ...moves.map((name) => Keyboard.addListener(name, (e) => onKeyboard(e))),
      Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => onKeyboard(null)),
    ];
    return () => all.forEach((l) => l.remove());
  }, []);

  /** Já se sabe a altura: parte mesmo de baixo do ecrã. */
  const rise = (height: number) => {
    if (risen.current) return;
    risen.current = true;
    y.set(height);
    go(covered.current || (field && Platform.OS === 'android' ? lastHeight : 0), 280);
  };
  const place = (height: number) => {
    setFull(height);
    box.current?.measureInWindow((_x, top, _w, h) => {
      bottom.current = top + h;
      // O ecrã pode encolher com o teclado: o que ele já deu não se sobe outra vez.
      if (edge.current) cover(Math.max(0, bottom.current - edge.current), 160);
    });
  };
  const lift = useAnimatedStyle(() => ({ transform: [{ translateY: y.get() }] }));
  const room = full - Math.max(keyboard, insets.bottom);

  return (
    <View ref={box} style={StyleSheet.absoluteFill} onLayout={(e) => place(e.nativeEvent.layout.height)}>
      <Animated.View entering={FadeIn.duration(180)} exiting={FadeOut.duration(180)} style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(12, 13, 14, 0.64)' }]}>
        <Press onPress={onClose} accessibilityLabel={label} style={StyleSheet.absoluteFill} />
      </Animated.View>
      {/* No browser não há teclado para acompanhar, e a animação tirava o cursor do campo. */}
      <Animated.View exiting={web ? undefined : SlideOutDown.duration(220)} pointerEvents="box-none" style={[StyleSheet.absoluteFill, styles.room]}>
        <Animated.View
          {...rest}
          accessibilityViewIsModal
          onLayout={(e) => rise(e.nativeEvent.layout.height)}
          style={[styles.card, { backgroundColor: color, maxHeight: Math.max(240, room - insets.top - 8) }, style, web ? null : lift]}>
          {/* Vem antes, para ficar sempre atrás do que o cartão mostra. */}
          <View pointerEvents="none" style={[styles.below, { backgroundColor: color }]} />
          {children(room)}
        </Animated.View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  room: { justifyContent: 'flex-end' },
  card: { paddingTop: 10, paddingBottom: 8, borderTopLeftRadius: 26, borderTopRightRadius: 26, boxShadow: '0 -12px 32px rgba(0, 0, 0, 0.35)' },
  // Entra 1 no cartão, para não se notar a junta. Preso pela base: no telemóvel, `top: '100%'` não conta as margens e tapava os botões.
  below: { position: 'absolute', left: 0, right: 0, bottom: -599, height: 600 },
});
