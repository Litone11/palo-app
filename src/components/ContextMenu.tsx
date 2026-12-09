import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Platform, View, type StyleProp, type ViewStyle } from 'react-native';

import { Popover } from '@/ui';

/** Quanto tempo o dedo fica parado até contar como toque longo. */
const HOLD_MS = 450;
/** O dedo mexeu mais do que isto: é um deslize (rolar a lista), não um toque longo. */
const SLOP = 10;

/**
 * O clique direito (no computador) ou o toque longo (no telemóvel) sobre
 * `children` abre `menu` onde se carregou; no telemóvel o menu sobe do fundo
 * como uma folha. Por cima de uma tarefa, manda o menu da tarefa.
 */
export function ContextMenu({ menu, children, style, width = 220 }: { menu: (close: () => void) => ReactNode; children: ReactNode; style?: StyleProp<ViewStyle>; width?: number }) {
  const ref = useRef<unknown>(null);
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const el = ref.current as unknown as HTMLElement | null;
    if (!el) return;
    const on = (e: MouseEvent) => {
      if ((e.target as Element).closest?.('[data-task-id]')) return;
      e.preventDefault();
      e.stopPropagation();
      setAt({ x: e.clientX, y: e.clientY });
    };
    el.addEventListener('contextmenu', on);

    // Toque longo: o dedo parado ~meio segundo abre o menu. Rolar a lista ou
    // largar antes não abre nada, e o toque que acaba o gesto não abre a nota.
    let timer: ReturnType<typeof setTimeout> | undefined;
    let from = { x: 0, y: 0 };
    const cancel = () => {
      clearTimeout(timer);
      timer = undefined;
    };
    const onStart = (e: TouchEvent) => {
      if (e.touches.length !== 1 || (e.target as Element).closest?.('[data-task-id]')) return;
      const t = e.touches[0];
      from = { x: t.clientX, y: t.clientY };
      cancel();
      timer = setTimeout(() => {
        timer = undefined;
        setAt({ x: from.x, y: from.y });
        const eat = (ev: Event) => {
          ev.stopPropagation();
          ev.preventDefault();
        };
        document.addEventListener('click', eat, true);
        setTimeout(() => document.removeEventListener('click', eat, true), 700);
      }, HOLD_MS);
    };
    const onMove = (e: TouchEvent) => {
      const t = e.touches[0];
      if (timer && t && Math.hypot(t.clientX - from.x, t.clientY - from.y) > SLOP) cancel();
    };
    el.addEventListener('touchstart', onStart, { passive: true });
    el.addEventListener('touchmove', onMove, { passive: true });
    el.addEventListener('touchend', cancel);
    el.addEventListener('touchcancel', cancel);
    // Sem a chamada do iOS nem a seleção de texto a abrir-se por cima do menu.
    if (window.matchMedia?.('(pointer: coarse)').matches) {
      el.style.setProperty('-webkit-touch-callout', 'none');
      // Num campo de texto, o iOS deixa de deixar escrever se o pai não for selecionável.
      if (!el.querySelector('input, textarea')) {
        el.style.setProperty('-webkit-user-select', 'none');
        el.style.setProperty('user-select', 'none');
      }
    }
    return () => {
      cancel();
      el.removeEventListener('contextmenu', on);
      el.removeEventListener('touchstart', onStart);
      el.removeEventListener('touchmove', onMove);
      el.removeEventListener('touchend', cancel);
      el.removeEventListener('touchcancel', cancel);
    };
  }, []);
  const close = () => setAt(null);
  return (
    <View ref={(n) => { ref.current = n; }} style={style}>
      {children}
      <Popover anchor={at ? { x: at.x, y: at.y, width: 0, height: 0 } : null} onClose={close} width={width}>
        {menu(close)}
      </Popover>
    </View>
  );
}
