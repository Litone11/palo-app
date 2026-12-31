import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Keyboard, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View, type ScrollViewInstance, type TextInputInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { linkedTaskIds, parseLine, serialize, type Block, type BlockKind } from '@/lib/markdown';
import { byListOrder } from '@/lib/lists';
import { rememberRecent } from '@/lib/recent';
import { noteTitle, useStore } from '@/lib/store';
import type { Note as NoteRow, Task } from '@/lib/types';

import { useCard, usePlace } from '../cardState';
import { ColorHead } from '../ColorHead';
import { ChooseFolder, nameOf } from '../folders';
import { Glyph, type GlyphName } from '../Glyphs';
import { goBack } from '../Header';
import { GrowingInput, holdFocus, Press, useKeyboardUp, Words } from '../kit';
import { C, font, toneOf, web } from '../look';
import { Glass } from '../NavBar';
import { NoteLine, type LineActs } from '../NoteLine';
import { ago, blockOf, enter, erase, flat, insert, numbers, taskLine, toBody, toLines, turn, type, type Caret, type Edit, type Line } from '../noteText';
import { SheetItem, SheetTitle, useSheet } from '../Sheet';
import { useSay } from '../toast';
import { useNoteText } from '../useNoteText';

export default function Note() {
  const { id, fresh } = useLocalSearchParams<{ id: string; fresh?: string }>();
  const { notes, ready } = useStore();
  const note = notes.find((n) => n.id === id);
  useEffect(() => {
    if (id) rememberRecent({ kind: 'note', id });
  }, [id]);
  if (note) return <Page key={note.id} note={note} fresh={!!fresh} />;
  return (
    <View style={{ flex: 1 }}>
      <ColorHead tone={toneOf(null)} home="/notes" label="Voltar" bottom={16}>{null}</ColorHead>
      {ready ? <Words color={C.sec} style={{ padding: 24 }}>Esta nota já não existe.</Words> : <ActivityIndicator color={C.sec} style={{ marginTop: 48 }} />}
    </View>
  );
}

const tools: { icon: GlyphName; label: string; kind?: BlockKind; task?: 'new' | 'existing' }[] = [
  { icon: 'heading', label: 'Título', kind: 'h2' },
  { icon: 'list', label: 'Lista', kind: 'bullet' },
  { icon: 'box', label: 'Tarefa nova', task: 'new' },
  { icon: 'link', label: 'Tarefa existente', task: 'existing' },
  { icon: 'quote', label: 'Citação', kind: 'quote' },
];
/** O que a barra tapa por baixo do texto. */
const TOOLS = 76;

/**
 * Uma nota escreve-se no sítio, linha a linha. Uma caixa de visto é uma tarefa
 * da app: aparece no dia dela, no projeto da nota, e abre no cartão.
 */
function Page({ note, fresh }: { note: NoteRow; fresh: boolean }) {
  const store = useStore();
  const { open, edit, start } = useCard();
  const { title, lines, now, empty, change, save } = useNoteText(note);
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardUp();
  const sheet = useSheet();
  const say = useSay();
  const folder = store.folders.find((f) => f.id === note.folder_id && !f.deleted_at);
  const tone = toneOf(folder);

  const where = useMemo(() => ({ folder: note.folder_id }), [note.folder_id]);
  usePlace(where, everything);

  const inputs = useRef(new Map<number, TextInputInstance>());
  const carets = useRef(new Map<number, { start: number; end: number }>());
  const spots = useRef(new Map<number, { y: number; height: number }>());
  const pending = useRef<Caret | null>(null);
  const view = useRef({ y: 0, height: 0 });
  const scroller = useRef<ScrollViewInstance>(null);
  /** A linha onde se está ou se esteve: é a seguir a ela que se mete uma tarefa. */
  const here = useRef<number | null>(null);
  const [writing, setWriting] = useState(false);
  const left = useRef<ReturnType<typeof setTimeout> | null>(null);

  const byId = useMemo(() => new Map(store.tasks.filter((t) => !t.deleted_at).map((t) => [t.id, t])), [store.tasks]);
  const folders = useMemo(() => new Map(store.folders.map((f) => [f.id, f])), [store.folders]);
  const blocks = lines.map(blockOf);
  const count = numbers(blocks);
  const taskOf = (l: Line) => byId.get(blockOf(l).taskId ?? '');
  /** A linha de uma tarefa apagada fica no texto, escondida: volta se a tarefa sair do lixo. */
  const hidden = (l: Line) => !!blockOf(l).taskId && !taskOf(l);

  const caretOf = (key: number) => {
    if (!web) return carets.current.get(key);
    const el = inputs.current.get(key) as unknown as HTMLTextAreaElement | undefined;
    return el && { start: el.selectionStart, end: el.selectionEnd };
  };
  /** Anda com o texto até a linha onde se escreve ficar à vista, por cima da barra. */
  const reveal = (key: number | null) => {
    const spot = key === null ? undefined : spots.current.get(key);
    if (!spot) return;
    const low = spot.y + spot.height + 12 + TOOLS - view.current.height;
    if (low > view.current.y) scroller.current?.scrollTo({ y: low, animated: true });
    else if (spot.y - 12 < view.current.y) scroller.current?.scrollTo({ y: Math.max(0, spot.y - 12), animated: true });
  };
  const apply = (next: Edit) => {
    if (next.caret) pending.current = next.caret;
    change({ lines: next.lines });
  };
  // Depois de partir ou juntar linhas, o cursor vai para onde deve.
  useEffect(() => {
    const p = pending.current;
    const input = p && inputs.current.get(p.key);
    if (!p || !input) return;
    pending.current = null;
    input.focus();
    if (web) (input as unknown as HTMLTextAreaElement).setSelectionRange(p.at, p.at);
    else input.setSelection(p.at, p.at);
    carets.current.set(p.key, { start: p.at, end: p.at });
  });

  /** Uma linha de visto com texto passa a ser uma tarefa da app, no projeto da nota. */
  const settle = (key: number) => {
    const l = now().find((x) => x.key === key);
    const b = l && blockOf(l);
    if (b?.kind !== 'check' || b.taskId || !b.text.trim()) return;
    const task = store.addTask({
      title: flat(b.text),
      note_id: note.id,
      folder_id: note.folder_id,
      ...(b.checked ? { is_completed: true, completed_at: new Date().toISOString() } : null),
    });
    change({ lines: now().map((x) => (x.key === key ? { key, text: taskLine(task) } : x)) });
    save();
  };
  /** Tira a linha da nota; a tarefa continua na app. */
  const takeOut = (key: number, task: Task) => {
    const before = now();
    const rest = before.filter((l) => l.key !== key);
    change({ lines: rest.length ? rest : toLines('') });
    save();
    if (task.note_id === note.id) store.updateTask(task.id, { note_id: null });
    say('Tarefa tirada da nota', () => {
      const i = before.findIndex((l) => l.key === key);
      change({ lines: [...now().slice(0, i), before[i], ...now().slice(i)] });
      save();
      if (task.note_id === note.id) store.updateTask(task.id, { note_id: note.id });
    });
  };

  const latest: LineActs = {
    ref: (key, input) => {
      if (input) inputs.current.set(key, input);
      else inputs.current.delete(key);
    },
    type: (key, t) => apply(type(now(), key, t)),
    enter: (key) => {
      const l = now().find((x) => x.key === key);
      if (!l) return;
      apply(enter(now(), key, Math.min(caretOf(key)?.start ?? Infinity, blockOf(l).text.length)));
      settle(key);
    },
    erase: (key) => {
      const l = now().find((x) => x.key === key);
      // Ao tocar numa linha vazia, o telemóvel pode não dizer onde ficou o cursor: só pode estar no início.
      const at = caretOf(key) ?? (l && !blockOf(l).text ? { start: 0, end: 0 } : undefined);
      if (!at || at.start || at.end) return false;
      const next = erase(now(), key, (l) => !!taskOf(l), hidden);
      if (!next) return false;
      apply(next);
      if (!next.caret) Keyboard.dismiss();
      return true;
    },
    focus: (key) => {
      if (left.current) clearTimeout(left.current);
      here.current = key;
      setWriting(true);
      setTimeout(() => reveal(key), 80);
    },
    blur: (key) => {
      // Passar de uma linha para outra não é deixar de escrever.
      left.current = setTimeout(() => setWriting(false), 80);
      settle(key);
    },
    select: (key, at) => carets.current.set(key, at),
    place: (key, y, height) => {
      const grew = spots.current.get(key)?.height !== height;
      spots.current.set(key, { y, height });
      if (grew && key === here.current && inputs.current.get(key)?.isFocused()) reveal(key);
    },
    tick: (key) => {
      const l = now().find((x) => x.key === key);
      if (!l) return;
      const task = taskOf(l);
      const b = blockOf(l);
      if (task) store.toggleTask(task);
      else change({ lines: now().map((x) => (x === l ? { key, text: serialize({ ...b, checked: !b.checked }) } : x)) });
    },
    edit: (task) => edit(task.id),
    options: (key, task) => {
      Keyboard.dismiss();
      sheet((close) => (
        <>
          <SheetTitle>{task.title || 'Sem nome'}</SheetTitle>
          <SheetItem icon="close" title="Tirar da nota" detail="Continua na app" onPress={() => { close(); takeOut(key, task); }} />
          <SheetItem icon="trash" danger title="Apagar a tarefa" onPress={() => { close(); store.trash('tasks', task.id); say('Tarefa apagada', () => store.restore('tasks', task.id)); }} />
        </>
      ));
    },
  };
  // As linhas recebem sempre as mesmas funções: escrever numa não redesenha as outras.
  const acts = useStable(latest);

  // As tarefas que nasceram nesta nota e não estão no texto vão para o fim dele.
  const inText = new Set(blocks.map((b) => b.taskId));
  const strays = store.tasks.filter((t) => t.note_id === note.id && !t.deleted_at && !inText.has(t.id)).sort(byListOrder);
  // O nome e o visto podem mudar noutro ecrã: o texto guardado acompanha.
  const stale = lines.some((l) => {
    const t = taskOf(l);
    const b = blockOf(l);
    return !!t && (flat(t.title) !== flat(b.text) || t.is_completed !== b.checked);
  });
  const match = useEffectEvent(() => {
    const next = now().map((l) => {
      const t = taskOf(l);
      return t ? { key: l.key, text: taskLine(t) } : l;
    });
    change({ lines: strays.reduce((all, t) => insert(all, null, taskLine(t)).lines, next) });
    save();
  });
  const strayKey = strays.map((t) => t.id).join();
  useEffect(() => {
    if (stale || strayKey) match();
  }, [stale, strayKey]);

  // Uma nota acabada de criar onde não se escreveu nada não fica.
  const drop = useEffectEvent(() => {
    if (fresh && empty()) store.purge('notes', note.id);
  });
  useEffect(() => () => drop(), []);

  const put = (task: Task) => {
    const next = insert(now(), here.current, taskLine(task));
    here.current = next.key;
    change({ lines: next.lines });
    save();
    setTimeout(() => reveal(next.key), 120);
  };
  const use = ({ kind, task }: (typeof tools)[number]) => {
    if (task) return start(where, { id: note.id, taken: linkedTaskIds(toBody(now())), put, existing: task === 'existing' });
    const l = now().find((x) => x.key === here.current);
    if (l && !blockOf(l).taskId) return apply(turn(now(), l.key, kind!));
    const next = insert(now(), here.current, '');
    apply(turn(next.lines, next.key, kind!));
  };
  /** Tocar por baixo do texto continua a escrever no fim. */
  const atEnd = () => {
    const end = [...now()].reverse().find((l) => !hidden(l));
    if (end && !taskOf(end)) return inputs.current.get(end.key)?.focus();
    const next = insert(now(), end?.key ?? null, '');
    apply({ lines: next.lines, caret: { key: next.key, at: 0 } });
  };

  const compact = keyboard && writing;
  const isEmpty = lines.length === 1 && !lines[0].text;
  const shown = lines.map((l, i) => ({ l, b: blocks[i], n: count[i] })).filter((x) => !hidden(x.l));
  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
      {/* A barra prende-se a esta caixa, que acaba onde o teclado começa. */}
      <View style={{ flex: 1 }}>
        <ColorHead
          tone={tone}
          home="/notes"
          label="Voltar"
          middle={compact ? title || 'Sem título' : ''}
          bottom={compact ? 8 : 24}
          onMore={() => { Keyboard.dismiss(); sheet((close) => <Options id={note.id} close={close} />); }}>
          {!compact && (
            <>
              <GrowingInput
                autoFocus={fresh}
                value={title}
                onChangeText={(t) => change({ title: t })}
                onEnter={() => inputs.current.get(now()[0].key)?.focus()}
                placeholder="Sem título"
                accessibilityLabel="Título da nota"
                minHeight={40}
                textStyle={styles.title}
                style={{ marginHorizontal: 24, marginTop: 26 }}
              />
              <View style={styles.facts}>
                <Press onPress={() => sheet((close) => <MoveNote id={note.id} close={close} />)} hitSlop={{ top: 14, bottom: 14 }} accessibilityLabel={folder ? `Projeto: ${nameOf(folder)}` : 'Pôr num projeto'} style={{ flexShrink: 1 }}>
                  <Words size={14} line={19} weight="medium" color={tone.soft} numberOfLines={1}>{folder ? nameOf(folder) : 'Pôr num projeto'}</Words>
                </Press>
                <Words size={14} line={19} color={tone.soft}>{ago(note.updated_at)}</Words>
              </View>
            </>
          )}
        </ColorHead>
        <ScrollView
          ref={scroller}
          keyboardShouldPersistTaps="handled"
          // No browser, o texto a subir sozinho também contava como arrastar, e tirava o cursor.
          keyboardDismissMode={Platform.select({ ios: 'interactive', android: 'on-drag', default: 'none' })}
          showsVerticalScrollIndicator={false}
          scrollEventThrottle={32}
          onScroll={(e) => { view.current.y = e.nativeEvent.contentOffset.y; }}
          onLayout={(e) => {
            view.current.height = e.nativeEvent.layout.height;
            // O teclado abriu: a linha onde se escreve pode ter ficado por trás dele.
            if (compact) reveal(here.current);
          }}
          contentContainerStyle={styles.text}>
          {shown.map(({ l, b, n }, i) => {
            const task = taskOf(l);
            const same = (x?: { b: Block }) => b.kind === 'quote' && x?.b.kind === 'quote';
            return (
              <NoteLine
                key={l.key}
                line={l}
                block={b}
                number={n}
                task={task}
                folder={folders.get((task ? task.folder_id : note.folder_id) ?? '')}
                editing={!!task && open?.id === task.id}
                placeholder={isEmpty ? 'Escreve aqui' : undefined}
                first={b.kind === 'quote' ? !same(shown[i - 1]) : i === 0}
                last={!same(shown[i + 1])}
                acts={acts}
              />
            );
          })}
          <Press onPress={atEnd} accessible={false} style={{ flexGrow: 1, minHeight: 80 }} />
        </ScrollView>
        {!open && (
          <View {...holdFocus} accessibilityRole="toolbar" accessibilityLabel="Inserir na nota" style={[styles.tools, { bottom: keyboard ? 8 : Math.max(insets.bottom, 16) }]}>
            <Glass />
            {tools.map((t) => (
              <Press key={t.label} onPress={() => use(t)} accessibilityLabel={t.label} style={styles.tool}><Glyph name={t.icon} size={21} /></Press>
            ))}
          </View>
        )}
      </View>
    </KeyboardAvoidingView>
  );
}

const everything = () => true;

/** As funções de agora por trás de umas que nunca mudam. */
function useStable(latest: LineActs): LineActs {
  const ref = useRef(latest);
  useLayoutEffect(() => {
    ref.current = latest;
  });
  return useMemo(
    () => ({
      ref: (key, input) => ref.current.ref(key, input),
      type: (key, text) => ref.current.type(key, text),
      enter: (key) => ref.current.enter(key),
      erase: (key) => ref.current.erase(key),
      focus: (key) => ref.current.focus(key),
      blur: (key) => ref.current.blur(key),
      select: (key, at) => ref.current.select(key, at),
      place: (key, y, height) => ref.current.place(key, y, height),
      tick: (key) => ref.current.tick(key),
      edit: (task) => ref.current.edit(task),
      options: (key, task) => ref.current.options(key, task),
    }),
    [],
  );
}

function MoveNote({ id, close }: { id: string; close: () => void }) {
  const { notes, updateNote } = useStore();
  return (
    <ChooseFolder
      title="Projeto da nota"
      value={notes.find((n) => n.id === id)?.folder_id ?? null}
      onPick={(folder_id) => {
        updateNote(id, { folder_id });
        close();
      }}
    />
  );
}

function Options({ id, close }: { id: string; close: () => void }) {
  const store = useStore();
  const sheet = useSheet();
  const say = useSay();
  const note = store.notes.find((n) => n.id === id);
  if (!note) return null;
  return (
    <>
      <SheetTitle>{noteTitle(note)}</SheetTitle>
      <SheetItem icon="folder" title="Mudar de projeto" onPress={() => sheet((shut) => <MoveNote id={id} close={shut} />)} />
      <SheetItem
        icon="copy"
        title="Duplicar"
        onPress={() => {
          close();
          // Uma tarefa só vive numa nota: na cópia, as caixas ficam sem ligação.
          const body = note.body.split('\n').map((l) => (linkedTaskIds(l).length ? serialize({ ...parseLine(l), taskId: null }) : l)).join('\n');
          const copy = store.addNote({ title: note.title ? `${note.title} (cópia)` : '', body, folder_id: note.folder_id });
          router.push(`/note/${copy.id}`);
        }}
      />
      <SheetItem
        danger
        icon="trash"
        title="Apagar a nota"
        onPress={() => {
          close();
          store.trash('notes', id);
          say('Nota apagada', () => store.restore('notes', id));
          goBack('/notes');
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  title: { fontFamily: font.display, fontSize: 36, lineHeight: 40, letterSpacing: -1 },
  facts: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingHorizontal: 24, paddingTop: 14 },
  text: { flexGrow: 1, paddingHorizontal: 24, paddingTop: 24, paddingBottom: TOOLS },
  tools: { position: 'absolute', left: 16, right: 16, flexDirection: 'row', padding: 5, borderRadius: 30, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(255, 255, 255, 0.08)' },
  tool: { flex: 1, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
});
