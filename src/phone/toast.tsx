import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { AccessibilityInfo, StyleSheet } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Press, Words } from './kit';
import { C } from './look';

type Note = { text: string; undo?: () => void };
type Say = (text: string, undo?: () => void) => void;

const SayContext = createContext<Say>(() => {});
const NoteContext = createContext<{ note: Note | null; clear: () => void }>({ note: null, clear: () => {} });

/** Diz uma coisa por uns segundos, com "Desfazer" quando se passa como. */
export const useSay = () => useContext(SayContext);

export function SayProvider({ children }: { children: ReactNode }) {
  const [note, setNote] = useState<Note | null>(null);
  const say = useCallback<Say>((text, undo) => {
    setNote({ text, undo });
    AccessibilityInfo.announceForAccessibility(undo ? `${text}. Desfazer disponível.` : text);
  }, []);
  useEffect(() => {
    if (!note) return;
    const timer = setTimeout(() => setNote(null), 6000);
    return () => clearTimeout(timer);
  }, [note]);
  const shown = useMemo(() => ({ note, clear: () => setNote(null) }), [note]);
  return (
    <SayContext.Provider value={say}>
      <NoteContext.Provider value={shown}>{children}</NoteContext.Provider>
    </SayContext.Provider>
  );
}

/** Fica por cima da navegação; com o cartão aberto (`up`), vai para o cimo do ecrã. */
export function NoteHost({ up }: { up: boolean }) {
  const { note, clear } = useContext(NoteContext);
  const insets = useSafeAreaInsets();
  if (!note) return null;
  return (
    <Animated.View
      key={note.text}
      entering={FadeIn.duration(160)}
      exiting={FadeOut.duration(140)}
      accessibilityLiveRegion="polite"
      style={[styles.note, up ? { top: insets.top + 6 } : { bottom: insets.bottom + 100 }]}>
      <Words size={14} line={19} style={{ flex: 1, paddingVertical: 8 }}>{note.text}</Words>
      {note.undo && (
        <Press
          onPress={() => {
            note.undo?.();
            clear();
          }}
          style={styles.undo}>
          <Words size={14} weight="bold" color={C.acc}>Desfazer</Words>
        </Press>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  note: {
    position: 'absolute', left: 16, right: 16, minHeight: 48, paddingLeft: 18, paddingRight: 4, paddingVertical: 4, borderRadius: 24,
    backgroundColor: C.toast, flexDirection: 'row', alignItems: 'center', gap: 8, boxShadow: '0 14px 34px rgba(0, 0, 0, 0.45)',
  },
  undo: { height: 44, paddingHorizontal: 14, justifyContent: 'center' },
});
