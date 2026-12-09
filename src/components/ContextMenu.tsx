import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Platform, View, type StyleProp, type ViewStyle } from 'react-native';

import { Popover } from '@/ui';

/**
 * O clique direito (no computador) sobre `children` abre `menu` onde se
 * carregou. Por cima de uma tarefa, manda o menu da tarefa.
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
    return () => el.removeEventListener('contextmenu', on);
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
