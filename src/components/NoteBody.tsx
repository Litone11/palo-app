import { useEffect, useImperativeHandle, useRef, type Ref } from 'react';
import { Platform, Pressable, StyleSheet, TextInput, View, type TextInputInstance, type TextInputKeyPressEvent, type TextStyle } from 'react-native';

import { Checkbox } from '@/components/tasks';
import { continuation, isList, parseLine, serialize, type Block } from '@/lib/markdown';
import { useStore } from '@/lib/store';
import type { Note } from '@/lib/types';
import { space, tabular, type TypeScale } from '@/theme/tokens';
import { useColors, useType } from '@/theme/theme';
import { Text } from '@/ui';

export type NoteBodyHandle = { focusStart: () => void };

const web = Platform.OS === 'web';

/** Põe o cursor numa linha, numa posição. */
function focusAt(input: TextInputInstance | null | undefined, at: number) {
  if (!input) return;
  input.focus();
  if (web) (input as unknown as HTMLTextAreaElement).setSelectionRange?.(at, at);
  else (input as unknown as { setSelection?: (s: number, e: number) => void }).setSelection?.(at, at);
}

const variantOf = (b: Block, type: TypeScale): TextStyle =>
  b.kind === 'h1' ? type.title : b.kind === 'h2' ? type.headline : b.kind === 'h3' ? { ...type.body, fontFamily: type.rowStrong.fontFamily, fontWeight: type.rowStrong.fontWeight } : type.body;

/**
 * O corpo da nota, escrito linha a linha. Cada linha é um campo com o aspeto
 * do que é — título, ponto de lista, número, caixa de visto, citação — e a
 * sintaxe só existe no texto guardado. Escrever "# ", "- ", "1. " ou "[] " no
 * início de uma linha transforma-a; Enter continua a lista; apagar no início
 * desfaz a transformação e depois junta à linha de cima.
 *
 * Uma caixa de visto com texto passa a ser uma tarefa da nota quando se sai da
 * linha: o visto e o título ficam ligados à tarefa nos dois sentidos.
 */
export function NoteBody({ note, ref }: { note: Note; ref?: Ref<NoteBodyHandle> }) {
  const c = useColors();
  const type = useType();
  const store = useStore();
  const lines = note.body.split('\n');
  const blocks = lines.map(parseLine);
  const inputs = useRef<(TextInputInstance | null)[]>([]);
  const selection = useRef<{ start: number; end: number }[]>([]);
  const pending = useRef<{ i: number; at: number } | null>(null);

  useImperativeHandle(ref, () => ({ focusStart: () => focusAt(inputs.current[0], 0) }));

  // Depois de partir ou juntar linhas, o cursor vai para onde deve.
  useEffect(() => {
    const p = pending.current;
    if (!p) return;
    pending.current = null;
    focusAt(inputs.current[p.i], p.at);
  });

  const commit = (next: string[], focus?: { i: number; at: number }) => {
    if (focus) pending.current = focus;
    store.updateNote(note.id, { body: next.join('\n') });
  };
  const replace = (i: number, ...with_: string[]) => [...lines.slice(0, i), ...with_, ...lines.slice(i + 1)];

  const taskOf = (b: Block) => (b.taskId ? store.tasks.find((t) => t.id === b.taskId && !t.deleted_at) : undefined);
  const createTask = (b: Block) =>
    store.addTask({
      title: b.text.trim(),
      note_id: note.id,
      folder_id: note.folder_id,
      ...(b.checked ? { is_completed: true, completed_at: new Date().toISOString() } : {}),
    }).id;
  const rename = (before: Block, after: Block) => {
    if (after.taskId && after.text.trim() && after.text !== before.text) store.updateTask(after.taskId, { title: after.text.trim() });
  };

  const caret = (i: number) => {
    if (web) {
      const el = inputs.current[i] as unknown as HTMLTextAreaElement | null;
      return { start: el?.selectionStart ?? 0, end: el?.selectionEnd ?? 0 };
    }
    return selection.current[i] ?? { start: blocks[i].text.length, end: blocks[i].text.length };
  };

  const change = (i: number, text: string) => {
    const b = blocks[i];
    if (!text.includes('\n')) {
      // Reler a linha é o que transforma "# " num título ou "[] " numa caixa.
      const next = parseLine(serialize({ ...b, text }));
      rename(b, next);
      commit(replace(i, serialize(next)), next.kind !== b.kind ? { i, at: next.text.length } : undefined);
      return;
    }
    const parts = text.split('\n');
    const enter = parts.length === 2;
    // Enter numa linha de lista vazia sai da lista.
    if (enter && !b.text && !parts[0] && !parts[1] && (isList(b) || b.kind === 'quote')) {
      commit(replace(i, ''), { i, at: 0 });
      return;
    }
    // Enter no início de uma linha com texto abre uma linha vazia por cima.
    if (enter && !parts[0] && b.text) {
      commit(replace(i, '', lines[i]), { i: i + 1, at: 0 });
      return;
    }
    const head: Block = { ...b, text: parts[0] };
    if (head.kind === 'check' && !head.taskId && head.text.trim()) head.taskId = createTask(head);
    else rename(b, head);
    // Colar várias linhas lê cada uma como markdown; Enter continua a lista.
    const tail = enter ? [continuation(b, parts[1])] : parts.slice(1).map(parseLine);
    const last = tail[tail.length - 1];
    commit(replace(i, serialize(head), ...tail.map(serialize)), enter ? { i: i + 1, at: 0 } : { i: i + tail.length, at: last.text.length });
  };

  const key = (i: number, e: TextInputKeyPressEvent) => {
    const k = e.nativeEvent.key;
    const b = blocks[i];
    const at = caret(i);
    if (k === 'Backspace' && at.start === 0 && at.end === 0) {
      if (b.kind !== 'p') {
        commit(replace(i, b.text), { i, at: 0 });
      } else if (i > 0) {
        const prev = blocks[i - 1];
        const merged = { ...prev, text: prev.text + b.text };
        rename(prev, merged);
        commit([...lines.slice(0, i - 1), serialize(merged), ...lines.slice(i + 1)], { i: i - 1, at: prev.text.length });
      } else return;
      e.preventDefault();
    } else if (web && k === 'ArrowUp' && at.start === 0 && i > 0) {
      e.preventDefault();
      focusAt(inputs.current[i - 1], blocks[i - 1].text.length);
    } else if (web && k === 'ArrowDown' && at.end === b.text.length && i < blocks.length - 1) {
      e.preventDefault();
      focusAt(inputs.current[i + 1], 0);
    }
  };

  const blur = (i: number) => {
    const b = blocks[i];
    if (b?.kind === 'check' && !b.taskId && b.text.trim()) commit(replace(i, serialize({ ...b, taskId: createTask(b) })));
  };

  const toggle = (i: number) => {
    const b = blocks[i];
    const task = taskOf(b);
    if (task) store.toggleTask(task);
    commit(replace(i, serialize({ ...b, checked: task ? !task.is_completed : !b.checked })));
  };

  // A numeração mostrada segue a ordem, mesmo que o texto diga outra coisa.
  const numbers: number[] = [];
  blocks.forEach((b, i) => {
    numbers[i] = b.kind === 'number' ? (blocks[i - 1]?.kind === 'number' ? numbers[i - 1] + 1 : b.n || 1) : 0;
  });

  return (
    <View>
      {blocks.map((b, i) => {
        const task = taskOf(b);
        const done = b.kind === 'check' && (task ? task.is_completed : b.checked);
        const style = variantOf(b, type);
        const gutter = { height: style.lineHeight };
        return (
          <View key={i} style={[styles.line, b.kind[0] === 'h' && i > 0 && blocks[i - 1].text !== '' && styles.heading]}>
            {b.kind === 'bullet' ? (
              <View style={[styles.gutter, gutter]}>
                <View style={[styles.dot, { backgroundColor: c.textTertiary }]} />
              </View>
            ) : b.kind === 'number' ? (
              <View style={[styles.gutter, gutter]}>
                <Text variant="body" color="textTertiary" style={tabular}>{numbers[i]}.</Text>
              </View>
            ) : b.kind === 'check' ? (
              <View style={[styles.gutter, gutter]}>
                <Checkbox checked={done} onPress={() => toggle(i)} label={b.text || 'Tarefa da nota'} />
              </View>
            ) : b.kind === 'quote' ? (
              <View style={[styles.quote, { backgroundColor: c.textQuaternary }]} />
            ) : null}
            <TextInput
              ref={(r) => {
                inputs.current[i] = r;
              }}
              value={b.text}
              onChangeText={(t) => change(i, t)}
              onKeyPress={(e) => key(i, e)}
              onBlur={() => blur(i)}
              onSelectionChange={(e) => {
                selection.current[i] = e.nativeEvent.selection;
              }}
              multiline
              scrollEnabled={false}
              placeholder={lines.length === 1 && i === 0 ? 'Escreve aqui… # título, - lista, [] tarefa' : undefined}
              placeholderTextColor={c.textQuaternary}
              accessibilityLabel={b.kind === 'check' ? 'Tarefa da nota' : undefined}
              style={[
                style,
                styles.input,
                { color: done || b.kind === 'quote' ? c.textTertiary : c.text },
                done && styles.done,
                web && (webInput as TextStyle),
              ]}
            />
          </View>
        );
      })}
      {/* Tocar por baixo do texto continua a escrever no fim. */}
      <Pressable
        accessible={false}
        onPress={() => focusAt(inputs.current[blocks.length - 1], blocks[blocks.length - 1].text.length)}
        style={{ minHeight: 160 }}
      />
    </View>
  );
}

const webInput = { outlineStyle: 'none', fieldSizing: 'content', resize: 'none' } as unknown;

const styles = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'flex-start', paddingVertical: 2 },
  heading: { paddingTop: space[4] },
  gutter: { width: 26, alignItems: 'flex-start', justifyContent: 'center' },
  dot: { width: 5, height: 5, borderRadius: 3, marginLeft: 6 },
  quote: { width: 3, alignSelf: 'stretch', borderRadius: 2, marginRight: space[3] },
  input: { flex: 1, padding: 0, paddingTop: 0, paddingBottom: 0, margin: 0, minWidth: 0 },
  done: { textDecorationLine: 'line-through' },
});
