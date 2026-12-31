import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { useStore } from '@/lib/store';
import type { Note } from '@/lib/types';

import { adopt, toBody, toLines, type Line } from './noteText';

type Text = {
  title: string;
  lines: Line[];
  /** O que está guardado, tal como se viu da última vez. */
  saved: { title: string; body: string };
  /** O que se escreveu e ainda não se guardou. */
  dirty: { title: boolean; body: boolean };
};

const PAUSE = 500;
const clean = { title: false, body: false };

/**
 * O texto de uma nota aberta. Escreve-se aqui e guarda-se quando se pára um
 * instante, e sempre ao sair: guardar a cada letra redesenhava a app toda. O
 * que muda noutro aparelho entra, menos no que se está a escrever.
 */
export function useNoteText(note: Note) {
  const { updateNote } = useStore();
  const [text, setText] = useState<Text>(() => ({ title: note.title, lines: toLines(note.body), saved: { title: note.title, body: note.body }, dirty: clean }));
  // As teclas chegam mais depressa do que o ecrã se redesenha: leem daqui o que é de agora.
  const now = useRef(text);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useLayoutEffect(() => {
    now.current = text;
  }, [text]);

  if ((note.title !== text.saved.title && !text.dirty.title) || (note.body !== text.saved.body && !text.dirty.body)) {
    setText({
      ...text,
      title: text.dirty.title ? text.title : note.title,
      lines: text.dirty.body || note.body === toBody(text.lines) ? text.lines : adopt(text.lines, note.body),
      saved: { title: text.dirty.title ? text.saved.title : note.title, body: text.dirty.body ? text.saved.body : note.body },
    });
  }

  const save = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const { title, lines, saved, dirty } = now.current;
    if (!dirty.title && !dirty.body) return;
    const body = toBody(lines);
    const patch = { ...(title !== saved.title ? { title } : null), ...(body !== saved.body ? { body } : null) };
    now.current = { ...now.current, saved: { title, body }, dirty: clean };
    setText(now.current);
    if (Object.keys(patch).length) updateNote(note.id, patch);
  }, [note.id, updateNote]);

  const change = useCallback(
    (patch: { title?: string; lines?: Line[] }) => {
      const { dirty } = now.current;
      now.current = { ...now.current, ...patch, dirty: { title: dirty.title || patch.title !== undefined, body: dirty.body || patch.lines !== undefined } };
      setText(now.current);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(save, PAUSE);
    },
    [save],
  );
  const lines = useCallback(() => now.current.lines, []);
  const empty = useCallback(() => !now.current.title.trim() && !toBody(now.current.lines).trim(), []);

  const last = useEffectEvent(save);
  useEffect(() => {
    const app = AppState.addEventListener('change', (state) => {
      if (state !== 'active') last();
    });
    return () => {
      app.remove();
      last();
    };
  }, []);

  return { title: text.title, lines: text.lines, now: lines, empty, change, save };
}
