import { memo } from 'react';
import { StyleSheet, View, type TextInputInstance, type TextStyle } from 'react-native';

import type { Block, BlockKind } from '@/lib/markdown';
import type { Folder, Task } from '@/lib/types';

import { GrowingInput, Press, Tick, Words } from './kit';
import { C, font, toneOf } from './look';
import type { Line } from './noteText';
import { shortDayOf } from './rows';

/** O que uma linha pode pedir ao texto onde está. */
export type LineActs = {
  ref: (key: number, input: TextInputInstance | null) => void;
  type: (key: number, text: string) => void;
  enter: (key: number) => void;
  erase: (key: number) => boolean;
  focus: (key: number) => void;
  blur: (key: number) => void;
  select: (key: number, at: { start: number; end: number }) => void;
  place: (key: number, y: number, height: number) => void;
  tick: (key: number) => void;
  edit: (task: Task) => void;
  options: (key: number, task: Task) => void;
};

const body: TextStyle = { fontFamily: font.regular, fontSize: 17, lineHeight: 27 };
const looks: Partial<Record<BlockKind, TextStyle>> = {
  h1: { fontFamily: font.display, fontSize: 28, lineHeight: 34, letterSpacing: -0.5 },
  h2: { fontFamily: font.display, fontSize: 23, lineHeight: 28, letterSpacing: -0.3 },
  h3: { fontFamily: font.bold, fontSize: 18, lineHeight: 25 },
  check: { fontFamily: font.regular, fontSize: 17, lineHeight: 24 },
  quote: { fontFamily: font.regular, fontSize: 17, lineHeight: 26 },
};
const names: Partial<Record<BlockKind, string>> = { h1: 'Título', h2: 'Título', h3: 'Título', bullet: 'Ponto de lista', number: 'Ponto de lista', check: 'Tarefa', quote: 'Citação' };

type Props = {
  line: Line;
  block: Block;
  number: number;
  /** A tarefa da app que vive nesta linha. */
  task?: Task;
  folder?: Folder;
  editing: boolean;
  placeholder?: string;
  /** Uma citação de várias linhas é um só cartão. */
  first: boolean;
  last: boolean;
  acts: LineActs;
};

/** Uma linha da nota, com o aspeto do que é. A sintaxe só existe no texto guardado. */
export const NoteLine = memo(function NoteLine({ line, block: b, number, task, folder, editing, placeholder, first, last, acts }: Props) {
  const { key } = line;
  const box = { onLayout: (e: { nativeEvent: { layout: { y: number; height: number } } }) => acts.place(key, e.nativeEvent.layout.y, e.nativeEvent.layout.height) };

  if (task) {
    const on = task.is_completed;
    const right = on ? '' : shortDayOf(task);
    const title = task.title || 'Sem nome';
    return (
      <View {...box} style={[styles.task, editing && { backgroundColor: C.card }]}>
        <Tick on={on} ring={toneOf(folder).ring} label={`Concluir ${title}`} onPress={() => acts.tick(key)} />
        <Press onPress={() => acts.edit(task)} onLongPress={() => acts.options(key, task)} accessibilityLabel={['Editar ' + title, right].filter(Boolean).join(', ')} accessibilityHint="Carrega sem largar para a tirar da nota" style={styles.taskBody}>
          <Words size={17} line={24} color={on ? C.sec : C.ink} style={[{ flex: 1 }, on && { textDecorationLine: 'line-through' }]}>{title}</Words>
          {!!right && <Words size={14} line={20} color={C.sec}>{right}</Words>}
        </Press>
      </View>
    );
  }

  const look = looks[b.kind] ?? body;
  const input = (
    <GrowingInput
      ref={(r) => acts.ref(key, r)}
      value={b.text}
      onChangeText={(t) => acts.type(key, t)}
      onEnter={() => acts.enter(key)}
      keepLines
      onKeyPress={(e) => {
        if (e.nativeEvent.key === 'Backspace' && acts.erase(key)) e.preventDefault();
      }}
      onFocus={() => acts.focus(key)}
      onBlur={() => acts.blur(key)}
      onSelectionChange={(e) => acts.select(key, e.nativeEvent.selection)}
      placeholder={placeholder}
      accessibilityLabel={names[b.kind] ?? 'Texto'}
      minHeight={look.lineHeight as number}
      textStyle={look}
      color={b.kind === 'check' && b.checked ? C.sec : C.ink}
      style={{ flex: 1 }}
    />
  );
  switch (b.kind) {
    case 'h1':
    case 'h2':
    case 'h3':
      return <View {...box} style={[styles.row, styles.heading, first && { paddingTop: 0 }]}>{input}</View>;
    case 'bullet':
      return <View {...box} style={styles.row}><View style={styles.gutter}><View style={styles.dot} /></View>{input}</View>;
    case 'number':
      return <View {...box} style={styles.row}><Words size={17} line={27} color={C.sec} style={[styles.gutter, { fontVariant: ['tabular-nums'] }]}>{`${number}.`}</Words>{input}</View>;
    case 'check':
      return <View {...box} style={styles.task}><Tick on={b.checked} ring={toneOf(folder).ring} label={`Concluir ${b.text}`} onPress={() => acts.tick(key)} /><View style={styles.checkText}>{input}</View></View>;
    case 'quote':
      return <View {...box} style={[styles.row, styles.quote, first && styles.quoteFirst, last && styles.quoteLast]}>{input}</View>;
    default:
      return <View {...box} style={styles.row}>{input}</View>;
  }
});

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  heading: { paddingTop: 22, paddingBottom: 6 },
  gutter: { width: 24, minHeight: 27, justifyContent: 'center' },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: C.sec, marginLeft: 3 },
  task: { flexDirection: 'row', alignItems: 'center', minHeight: 48, marginHorizontal: -12, borderRadius: 14 },
  taskBody: { flex: 1, minWidth: 0, alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', gap: 8, paddingRight: 12, paddingVertical: 8 },
  checkText: { flex: 1, flexDirection: 'row', paddingRight: 12, paddingVertical: 12 },
  quote: { paddingHorizontal: 18, backgroundColor: C.card },
  quoteFirst: { marginTop: 14, paddingTop: 16, borderTopLeftRadius: 20, borderTopRightRadius: 20 },
  quoteLast: { marginBottom: 14, paddingBottom: 16, borderBottomLeftRadius: 20, borderBottomRightRadius: 20 },
});
