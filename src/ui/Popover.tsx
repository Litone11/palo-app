import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Modal, Platform, Pressable, StyleSheet, useWindowDimensions, type GestureResponderEvent } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';

import { spring, timing } from '@/theme/motion';
import { elevation, layout, radius, space } from '@/theme/tokens';
import { useColors } from '@/theme/theme';

import { Sheet } from './Sheet';

type Rect = { x: number; y: number; width: number; height: number };

type Measurable = {
  getBoundingClientRect?: () => { x: number; y: number; width: number; height: number };
  measureInWindow?: (cb: (x: number, y: number, w: number, h: number) => void) => void;
};

/**
 * Um botão com o seu popover. O `trigger` desenha o botão e recebe a função
 * que abre; o conteúdo recebe a que fecha. A posição mede-se no próprio
 * clique, a partir do elemento carregado, para o popover nascer de onde o
 * botão está agora.
 */
export function Anchored({
  trigger,
  children,
  width,
}: {
  trigger: (open: (e: GestureResponderEvent) => void) => ReactNode;
  children: (close: () => void) => ReactNode;
  width?: number;
}) {
  const [anchor, setAnchor] = useState<Rect | null>(null);
  const open = useCallback((e: GestureResponderEvent) => {
    const target = e.currentTarget as unknown as Measurable;
    if (target.getBoundingClientRect) {
      const r = target.getBoundingClientRect();
      setAnchor({ x: r.x, y: r.y, width: r.width, height: r.height });
    } else {
      target.measureInWindow?.((x, y, w, h) => setAnchor({ x, y, width: w, height: h }));
    }
  }, []);
  const close = useCallback(() => setAnchor(null), []);
  return (
    <>
      {trigger(open)}
      <Popover anchor={anchor} onClose={close} width={width}>
        {children(close)}
      </Popover>
    </>
  );
}

const EXIT_MS = 120;

/**
 * Depois de um duplo clique fora que abriu outra coisa (`onDoubleOutside`),
 * o click desse gesto não chega a mais nada: chegava ao fundo do popover
 * e fechava logo o que acabou de abrir.
 */
let eatClick = false;
if (Platform.OS === 'web' && typeof document !== 'undefined') {
  document.addEventListener(
    'click',
    (e) => {
      if (!eatClick) return;
      eatClick = false;
      e.stopPropagation();
      e.preventDefault();
    },
    true,
  );
}

/**
 * Um painel pequeno que nasce do botão que o abriu: escolher "Quando", uma
 * pasta, uma cor. No telemóvel não há onde o pendurar, e vira uma folha.
 * Com `beside`, abre ao lado (à direita, ou à esquerda se não couber), como
 * os eventos num calendário: assim não tapa o que está por cima e por baixo.
 */
export function Popover({
  anchor,
  onClose,
  onDoubleOutside,
  children,
  width = 280,
  beside,
}: {
  anchor: Rect | null;
  onClose: () => void;
  /** Um duplo clique fora, no ponto `(x, y)` da janela: o primeiro fechou o popover, o segundo é para o que está por baixo. Devolve se fez alguma coisa. */
  onDoubleOutside?: (x: number, y: number) => boolean;
  children: ReactNode;
  width?: number;
  beside?: boolean;
}) {
  const c = useColors();
  const window = useWindowDimensions();
  // Na web (também a PWA no telemóvel) o popover abre junto ao botão, como no
  // Mac: nada de folhas a subir do fundo. Só a app nativa usa a folha.
  const wide = window.width >= layout.wideBreakpoint || Platform.OS === 'web';
  const narrow = window.width < layout.wideBreakpoint;
  // Num ecrã estreito, nunca mais largo do que o ecrã, e sempre por baixo/cima do botão.
  // Os grandes (datas, a tarefa) ocupam a largura do ecrã; os menus ficam do tamanho deles.
  width = narrow && width >= 260 ? window.width - space[2] * 2 : Math.min(width, window.width - space[2] * 2);
  if (narrow) beside = false;
  const [shown, setShown] = useState<Rect | null>(anchor);
  const [height, setHeight] = useState(0);
  const progress = useSharedValue(0);
  // Fechado com um clique fora: sai logo, sem animar, para o clique seguinte
  // (o segundo de um duplo clique) chegar ao que está por baixo.
  const instant = useRef(false);
  // O segundo clique de um duplo clique fora: o primeiro fechou o popover
  // (que ainda está a sair), este vai para quem está por baixo. No
  // calendário, dois cliques num dia criam lá uma tarefa com outra aberta.
  const backdrop = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (Platform.OS !== 'web' || !shown || !onDoubleOutside) return;
    const onDown = (e: MouseEvent) => {
      if (e.detail < 2 || !backdrop.current || e.target !== backdrop.current) return;
      if (!onDoubleOutside(e.clientX, e.clientY)) return;
      e.stopPropagation();
      e.preventDefault();
      eatClick = true;
    };
    document.addEventListener('mousedown', onDown, true);
    return () => document.removeEventListener('mousedown', onDown, true);
  }, [shown, onDoubleOutside]);
  // Clique direito com o popover aberto: o fundo dele apanhava-o e saía o
  // menu do browser. Fecha-se este e o clique vai para o que está por baixo,
  // que abre o seu menu (se tiver um).
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });
  useEffect(() => {
    if (Platform.OS !== 'web' || !shown) return;
    const onContext = (e: MouseEvent) => {
      const target = e.target as Element | null;
      if (!target || !backdrop.current?.parentElement?.contains(target)) return;
      e.preventDefault();
      e.stopPropagation();
      if (target !== backdrop.current) return;
      const { clientX: x, clientY: y } = e;
      instant.current = true;
      closeRef.current();
      setTimeout(() => {
        const under = document.elementsFromPoint(x, y).find((el) => !el.closest('[aria-modal]'));
        under?.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 2 }));
      }, 20);
    };
    document.addEventListener('contextmenu', onContext, true);
    return () => document.removeEventListener('contextmenu', onContext, true);
  }, [shown]);
  // Fica com a última posição enquanto a saída anima.
  if (anchor && anchor !== shown) setShown(anchor);

  // Só aparece depois de medido: assim nasce logo no sítio certo, por cima ou
  // por baixo do botão, sem saltar no primeiro frame.
  const measured = height > 0;
  useEffect(() => {
    if (!wide) return;
    if (anchor) {
      instant.current = false;
      if (measured) progress.set(withSpring(1, spring.snappy));
      return;
    }
    if (instant.current) {
      instant.current = false;
      progress.set(0);
      setShown(null);
      setHeight(0);
      return;
    }
    progress.set(withTiming(0, { ...timing.fast, duration: EXIT_MS }));
    const t = setTimeout(() => {
      setShown(null);
      setHeight(0);
    }, EXIT_MS);
    return () => clearTimeout(t);
  }, [anchor, wide, measured, progress]);

  // Por baixo do botão, alinhado à esquerda; se não couber, por cima e encostado.
  const margin = space[2];
  const below = shown ? shown.y + shown.height + 6 : 0;
  const above = !!shown && measured && below + height > window.height - margin;
  const toRight = !!shown && shown.x + shown.width + 8 + width <= window.width - margin;
  // Desliza sempre a partir do botão, esteja onde estiver.
  const fromX = beside ? (toRight ? -6 : 6) : 0;
  const fromY = beside ? 0 : above ? 4 : -4;
  const style = useAnimatedStyle(() => {
    const p = progress.get();
    return { opacity: p, transform: [{ translateX: (1 - p) * fromX }, { translateY: (1 - p) * fromY }, { scale: 0.97 + 0.03 * p }] };
  }, [fromX, fromY]);

  if (!wide) return <Sheet open={anchor !== null} onClose={onClose}>{children}</Sheet>;
  if (!shown) return null;

  const left = beside
    ? toRight ? shown.x + shown.width + 8 : Math.max(margin, shown.x - width - 8)
    : Math.min(Math.max(margin, shown.x), window.width - width - margin);
  const top = beside
    ? Math.min(Math.max(margin, shown.y - 12), window.height - height - margin)
    : above ? Math.max(margin, shown.y - height - 6) : below;

  return (
    <Modal visible transparent animationType="none" onRequestClose={onClose}>
      <Pressable
        style={StyleSheet.absoluteFill}
        ref={(n: unknown) => {
          backdrop.current = n as HTMLElement | null;
        }}
        onPress={() => {
          instant.current = true;
          onClose();
        }}
        accessibilityLabel="Fechar"
      />
      <Animated.View
        onLayout={(e) => setHeight(e.nativeEvent.layout.height)}
        style={[styles.popover, { left, top, width, maxHeight: window.height - margin * 2, backgroundColor: c.raised, borderColor: c.border, ...elevation(2, c) }, style]}>
        {children}
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  popover: { position: 'absolute', borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
});
