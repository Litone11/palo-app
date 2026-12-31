import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { BackHandler, ScrollView, StyleSheet, View } from 'react-native';

import { Glyph, type GlyphName } from './Glyphs';
import { Press, Words } from './kit';
import { C } from './look';
import { Rise } from './Rise';

type Content = (close: () => void) => ReactNode;
type Sheets = { content: Content | null; show: (content: Content) => void; close: () => void };

const SheetContext = createContext<Sheets>({ content: null, show: () => {}, close: () => {} });

/** Abre uma folha de escolhas por baixo, por cima da barra e do ecrã. */
export const useSheet = () => useContext(SheetContext).show;
export const useSheetOpen = () => !!useContext(SheetContext).content;

export function SheetProvider({ children }: { children: ReactNode }) {
  const [content, setContent] = useState<Content | null>(null);
  const show = useCallback((next: Content) => setContent(() => next), []);
  const close = useCallback(() => setContent(null), []);
  return <SheetContext.Provider value={{ content, show, close }}>{children}</SheetContext.Provider>;
}

export function SheetHost() {
  const { content, close } = useContext(SheetContext);
  return content ? <Sheet close={close}>{content(close)}</Sheet> : null;
}

function Sheet({ close, children }: { close: () => void; children: ReactNode }) {
  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      close();
      return true;
    });
    return () => back.remove();
  }, [close]);
  return (
    <Rise color={C.card} label="Fechar" onClose={close}>
      {() => (
        <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} style={styles.scroll} contentContainerStyle={{ paddingBottom: 4 }}>
          {children}
        </ScrollView>
      )}
    </Rise>
  );
}

export const SheetTitle = ({ children }: { children: string }) => (
  <Words accessibilityRole="header" weight="display" size={19} line={24} numberOfLines={1} style={styles.title}>{children}</Words>
);

/** Uma escolha. `mark` é o quadrado com a cor do projeto; `on`, a que está escolhida. */
export function SheetItem({ icon, mark, title, detail, on, danger, inset, onPress }: { icon?: GlyphName; mark?: string; title: string; detail?: string; on?: boolean; danger?: boolean; inset?: boolean; onPress: () => void }) {
  return (
    <Press onPress={onPress} accessibilityState={on === undefined ? undefined : { selected: on }} style={[styles.item, inset && { paddingLeft: 40 }]}>
      {icon && <Glyph name={icon} size={20} color={danger ? C.danger : C.sec} />}
      {mark && <View style={[styles.mark, { backgroundColor: mark }]} />}
      <Words size={16} line={22} numberOfLines={1} color={danger ? C.danger : C.ink} style={{ flex: 1 }}>{title}</Words>
      {!!detail && <Words size={14} line={20} color={C.sec} numberOfLines={1} style={{ flexShrink: 1 }}>{detail}</Words>}
      {on && <Glyph name="check" size={20} color={C.acc} weight={2.2} />}
    </Press>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 0, flexShrink: 1 },
  title: { paddingHorizontal: 20, paddingTop: 10, paddingBottom: 6 },
  item: { minHeight: 52, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', gap: 14 },
  mark: { width: 20, height: 20, borderRadius: 7 },
});
