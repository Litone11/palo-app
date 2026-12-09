import { useEffect, useImperativeHandle, useRef, useState, type ReactNode, type Ref } from 'react';
import { Platform, Pressable, StyleSheet, TextInput, View, type TextInputInstance, type TextInputKeyPressEvent, type TextStyle } from 'react-native';

import { Checkbox, PriorityBadge } from '@/components/tasks';
import { formatDue } from '@/lib/dates';
import { continuation, isList, linkedTaskIds, parseLine, serialize, type Block } from '@/lib/markdown';
import { useStore } from '@/lib/store';
import type { Note, Task } from '@/lib/types';
import { webData } from '@/lib/web';
import { elevation, radius, space, tabular, type TypeScale } from '@/theme/tokens';
import { useColors, useType } from '@/theme/theme';
import { Icon, Text, useIsWide, useToast, type IconName } from '@/ui';

import { ReorderItem, useReorder } from './Reorder';

import { openTaskWhereItLives, taskPlace } from './Search';
import { useFrame } from './editing';

export type NoteBodyHandle = { focusStart: () => void };

const web = Platform.OS === 'web';
const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
type Hover = { pressed: boolean; hovered?: boolean };
/** O lado dos botões da margem (+ e pega). */
const HANDLE = 28;

/** Os blocos que o "/" insere, com as palavras por onde se procuram. */
type Kind = Block['kind'];
/** Além dos blocos do markdown, meter aqui uma tarefa que já existe. */
type Pick = Kind | 'existing';
const kinds: { kind: Pick; label: string; hint: string; icon?: IconName; glyph?: string; words: string }[] = [
  { kind: 'p', label: 'Texto', hint: 'Um parágrafo simples', icon: 'text-outline', words: 'texto paragrafo text' },
  { kind: 'h1', label: 'Título 1', hint: 'Título grande', glyph: 'H1', words: 'titulo 1 h1 heading' },
  { kind: 'h2', label: 'Título 2', hint: 'Título médio', glyph: 'H2', words: 'titulo 2 h2 heading' },
  { kind: 'h3', label: 'Título 3', hint: 'Título pequeno', glyph: 'H3', words: 'titulo 3 h3 heading' },
  { kind: 'bullet', label: 'Lista', hint: 'Pontos', icon: 'list-outline', words: 'lista pontos bullet' },
  { kind: 'number', label: 'Lista numerada', hint: '1, 2, 3', glyph: '1.', words: 'lista numerada numeros number' },
  { kind: 'check', label: 'Tarefa', hint: 'Uma tarefa nova, aqui no texto', icon: 'checkbox-outline', words: 'tarefa task todo caixa visto nova' },
  { kind: 'existing', label: 'Tarefa existente', hint: 'Procurar uma tarefa da app e metê-la aqui', icon: 'link-outline', words: 'tarefa existente ligar procurar task link existing' },
  { kind: 'quote', label: 'Citação', hint: 'Um bloco à parte', icon: 'chatbox-outline', words: 'citacao quote' },
];
/** A linha é "/qualquer": abre o menu dos blocos. */
const slashQuery = (b: Block) => (b.kind === 'p' && /^\/[^\s/]{0,24}$/u.test(b.text) ? fold(b.text.slice(1)) : null);
const kindsFor = (q: string) => kinds.filter((k) => !q || fold(k.label).includes(q) || k.words.includes(q));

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
 * Uma caixa de visto é uma tarefa normal da app, metida no texto: com texto,
 * passa a ser uma tarefa nova quando se sai da linha (na pasta da nota), ou
 * liga-se a uma que já existe escolhendo-a das sugestões. O visto e o título
 * ficam ligados à tarefa nos dois sentidos, e a linha mostra quando e onde
 * ela vive, com um botão para a abrir lá.
 *
 * Como no Notion, cada linha é um bloco: "/" no início abre o menu dos tipos
 * (↑↓ e Enter, ou o rato), e no computador cada bloco tem, à esquerda, um +
 * que abre um bloco novo por baixo e uma pega para o arrastar para outro sítio.
 */
export function NoteBody({ note, ref }: { note: Note; ref?: Ref<NoteBodyHandle> }) {
  const c = useColors();
  const type = useType();
  const wide = useIsWide();
  const store = useStore();
  const lines = note.body.split('\n');
  const blocks = lines.map(parseLine);
  const inputs = useRef<(TextInputInstance | null)[]>([]);
  const selection = useRef<{ start: number; end: number }[]>([]);
  const pending = useRef<{ i: number; at: number } | null>(null);
  const frame = useFrame();
  const [focused, setFocused] = useState<number | null>(null);
  // Escolher uma sugestão tira o foco da linha: aí não se cria outra tarefa.
  const skipBlur = useRef(false);
  const inBody = new Set(linkedTaskIds(note.body));
  const [hover, setHover] = useState<number | null>(null);
  const [slashIdx, setSlashIdx] = useState(0);
  // Esc fecha o menu do "/" para aquela linha, até o texto mudar.
  const [slashOff, setSlashOff] = useState<string | null>(null);
  // A linha onde se está a procurar uma tarefa que já existe, e a escolhida.
  const [picking, setPicking] = useState<number | null>(null);
  const [hintIdx, setHintIdx] = useState(0);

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
  // Arrastar um bloco pela pega muda a ordem das linhas.
  const slot = useReorder(
    `note:${note.id}`,
    lines.map((_, i) => String(i)),
    (ids) => commit(ids.map((id) => lines[Number(id)])),
  );

  const taskOf = (b: Block) => (b.taskId ? store.tasks.find((t) => t.id === b.taskId && !t.deleted_at) : undefined);
  // A linha de uma tarefa apagada não se mostra: fica no texto, escondida, e
  // volta ao mesmo sítio se a tarefa sair do lixo.
  const hidden = blocks.map((b) => b.kind === 'check' && !!b.taskId && !taskOf(b));
  const prevShown = (i: number) => {
    for (let j = i - 1; j >= 0; j--) if (!hidden[j]) return j;
    return -1;
  };
  const nextShown = (i: number) => {
    for (let j = i + 1; j < blocks.length; j++) if (!hidden[j]) return j;
    return -1;
  };
  const toast = useToast();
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

  /** As tarefas que já existem e batem com o que se escreve numa caixa ainda sem tarefa. */
  const suggest = (i: number): Task[] => {
    const b = blocks[i];
    const q = fold(b?.text ?? '').trim();
    const pick = picking === i;
    if (b?.kind !== 'check' || b.taskId || (!pick && q.length < 2)) return [];
    const words = q.split(/\s+/).filter(Boolean);
    const open = store.tasks.filter((t) => !t.deleted_at && !t.is_completed && !inBody.has(t.id));
    const hits = open.filter((t) => {
      const title = fold(t.title);
      return words.every((w) => title.includes(w));
    });
    // A procurar: as que começam pelo que se escreveu primeiro, depois as mais recentes.
    if (pick) hits.sort((a, b) => Number(fold(b.title).startsWith(q)) - Number(fold(a.title).startsWith(q)) || b.updated_at.localeCompare(a.updated_at));
    return hits.slice(0, pick && wide ? 7 : 4);
  };
  const link = (i: number, t: Task) => {
    skipBlur.current = true;
    setPicking(null);
    setHintIdx(0);
    commit(replace(i, serialize({ ...blocks[i], text: t.title, checked: t.is_completed, taskId: t.id })), { i, at: t.title.length });
  };

  /** O menu do "/" da linha i, se estiver aberto: as opções que batem. */
  const slashFor = (i: number) => {
    const b = blocks[i];
    // No telemóvel não há "/": a barra por cima do teclado escolhe o tipo.
    const q = wide && focused === i && b ? slashQuery(b) : null;
    if (q === null || slashOff === `${i}:${b.text}`) return null;
    const options = kindsFor(q);
    return options.length ? options : null;
  };
  const turnInto = (i: number, pick: Pick) => {
    setSlashIdx(0);
    setHintIdx(0);
    setPicking(pick === 'existing' ? i : null);
    const kind: Kind = pick === 'existing' ? 'check' : pick;
    commit(replace(i, serialize({ ...blocks[i], kind, text: '', checked: false, taskId: null, n: 1 })), { i, at: 0 });
  };
  /** Muda o tipo da linha, mantendo o texto; tocar outra vez no mesmo volta a texto. */
  const setKind = (i: number, kind: Kind) => {
    const b = blocks[i];
    setPicking(null);
    setHintIdx(0);
    commit(replace(i, serialize({ ...b, kind: b.kind === kind ? 'p' : kind, checked: false, taskId: null, n: 1 })), { i, at: b.text.length });
  };
  /**
   * Procurar uma tarefa que já existe. Numa linha de texto, a procura abre
   * numa linha nova por baixo (o texto não se perde); numa caixa de visto
   * ainda sem tarefa, o que está escrito serve de pesquisa.
   */
  const pickExisting = (i: number) => {
    const b = blocks[i];
    setHintIdx(0);
    if (b.text && b.kind !== 'check') {
      setPicking(i + 1);
      commit([...lines.slice(0, i + 1), serialize({ ...b, kind: 'check', text: '', checked: false, taskId: null }), ...lines.slice(i + 1)], { i: i + 1, at: 0 });
      return;
    }
    setPicking(i);
    commit(replace(i, serialize({ ...b, kind: 'check', checked: false, taskId: null })), { i, at: b.text.length });
  };
  /** Sobe ou desce a linha, em vez de a arrastar. */
  const move = (i: number, dir: -1 | 1) => {
    const to = dir < 0 ? prevShown(i) : nextShown(i);
    if (to < 0) return;
    const next = [...lines];
    const [m] = next.splice(i, 1);
    next.splice(to, 0, m);
    commit(next, { i: to, at: blocks[i].text.length });
  };
  /** O + à esquerda: um bloco novo por baixo, já com o menu aberto. */
  const insertBelow = (i: number) => {
    setSlashIdx(0);
    commit([...lines.slice(0, i + 1), '/', ...lines.slice(i + 1)], { i: i + 1, at: 1 });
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
    if (picking === i) setHintIdx(0);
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
    const slash = slashFor(i);
    if (slash) {
      const n = slash.length;
      if (k === 'ArrowDown' || k === 'ArrowUp') {
        e.preventDefault();
        setSlashIdx((x) => (Math.min(x, n - 1) + (k === 'ArrowDown' ? 1 : n - 1)) % n);
        return;
      }
      if (k === 'Enter' || k === 'Tab') {
        e.preventDefault();
        turnInto(i, slash[Math.min(slashIdx, n - 1)].kind);
        return;
      }
      if (k === 'Escape') {
        e.preventDefault();
        setSlashOff(`${i}:${b.text}`);
        return;
      }
    }
    if (picking === i) {
      const hints = suggest(i);
      const n = hints.length;
      if (n && (k === 'ArrowDown' || k === 'ArrowUp')) {
        e.preventDefault();
        setHintIdx((x) => (Math.min(x, n - 1) + (k === 'ArrowDown' ? 1 : n - 1)) % n);
        return;
      }
      if (k === 'Enter' || (n && k === 'Tab')) {
        e.preventDefault();
        if (n) link(i, hints[Math.min(hintIdx, n - 1)]);
        return;
      }
      if (k === 'Escape') {
        e.preventDefault();
        setPicking(null);
        return;
      }
      // Sem nada escrito, apagar desfaz a procura e volta a ser texto.
      if (k === 'Backspace' && !b.text) {
        e.preventDefault();
        setPicking(null);
        commit(replace(i, ''), { i, at: 0 });
        return;
      }
    }
    if (k === 'Backspace' && at.start === 0 && at.end === 0) {
      const task = taskOf(b);
      const p = prevShown(i);
      if (b.kind === 'check' && task) {
        // Uma tarefa da app sai da nota inteira, e continua a existir na app.
        const before = note.body;
        const next = [...lines.slice(0, i), ...lines.slice(i + 1)];
        if (task.note_id === note.id) store.updateTask(task.id, { note_id: null });
        commit(next.length ? next : [''], p >= 0 ? { i: p, at: blocks[p].text.length } : { i: 0, at: 0 });
        toast('Tarefa tirada da nota', { label: 'Desfazer', onPress: () => store.updateNote(note.id, { body: before }) });
      } else if (b.kind !== 'p') {
        commit(replace(i, b.text), { i, at: 0 });
      } else if (p >= 0) {
        const prev = blocks[p];
        if (prev.kind === 'check' && taskOf(prev)) {
          // Por cima está uma tarefa: não se junta o texto a ela, só se sobe.
          if (b.text) focusAt(inputs.current[p], prev.text.length);
          else commit(replace(i), { i: p, at: prev.text.length });
        } else {
          const merged = { ...prev, text: prev.text + b.text };
          rename(prev, merged);
          commit([...lines.slice(0, p), serialize(merged), ...lines.slice(p + 1, i), ...lines.slice(i + 1)], { i: p, at: prev.text.length });
        }
      } else return;
      e.preventDefault();
    } else if (k === 'Tab' && suggest(i).length) {
      e.preventDefault();
      link(i, suggest(i)[0]);
    } else if (web && k === 'ArrowUp' && at.start === 0 && prevShown(i) >= 0) {
      e.preventDefault();
      focusAt(inputs.current[prevShown(i)], blocks[prevShown(i)].text.length);
    } else if (web && k === 'ArrowDown' && at.end === b.text.length && nextShown(i) >= 0) {
      e.preventDefault();
      focusAt(inputs.current[nextShown(i)], 0);
    }
  };

  const blur = (i: number) => {
    setFocused((f) => (f === i ? null : f));
    if (skipBlur.current) {
      skipBlur.current = false;
      return;
    }
    const b = blocks[i];
    // A procurar e sem escolher nada: a linha fica como estava, sem tarefa nova.
    if (picking === i) {
      setPicking(null);
      if (!b?.text.trim()) commit(replace(i, ''));
      return;
    }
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
        if (hidden[i]) return null;
        const task = taskOf(b);
        const done = b.kind === 'check' && (task ? task.is_completed : b.checked);
        const style = variantOf(b, type);
        const gutter = { height: style.lineHeight };
        const embed = b.kind === 'check' && !!task;
        const hints = focused === i ? suggest(i) : [];
        const slash = slashFor(i);
        const s = slot(i);
        const heading = b.kind[0] === 'h' && i > 0 && blocks[i - 1].text !== '';
        const padTop = embed ? 11 : heading ? space[5] : 4;
        return (
          <ReorderItem
            key={i}
            slot={s}
            style={slash || hints.length || picking === i ? { zIndex: 20 } : undefined}
            lifted={[styles.lifted, { backgroundColor: c.bg, ...elevation(2, c) }]}>
            {(grip) => (
              <View onPointerEnter={() => setHover(i)} onPointerLeave={() => setHover((h) => (h === i ? null : h))}>
              {/* Uma tarefa no texto leva a marca das linhas de tarefa: o clique direito abre o menu dela. */}
              <View
                {...(embed && task ? webData({ taskId: task.id, noteEmbed: '1' }) : {})}
                style={[styles.line, heading && styles.heading, embed && [styles.embed, { backgroundColor: c.well, borderColor: c.border }]]}>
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
                    <Checkbox checked={done} onPress={() => toggle(i)} label={b.text || 'Tarefa'} />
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
                  onFocus={() => setFocused(i)}
                  onBlur={() => blur(i)}
                  onSelectionChange={(e) => {
                    selection.current[i] = e.nativeEvent.selection;
                  }}
                  multiline
                  scrollEnabled={false}
                  placeholder={picking === i ? 'Procurar uma tarefa…' : (lines.length === 1 && i === 0) || (focused === i && !b.text && b.kind === 'p') ? (wide ? 'Escreve, ou carrega em / para inserir um bloco' : 'Escreve…') : undefined}
                  placeholderTextColor={c.textQuaternary}
                  accessibilityLabel={b.kind === 'check' ? 'Tarefa' : undefined}
                  style={[
                    style,
                    styles.input,
                    { color: done || b.kind === 'quote' ? c.textTertiary : c.text },
                    done && styles.done,
                    web && (webInput as TextStyle),
                  ]}
                />
                {embed && task && <TaskMeta task={task} onOpen={() => openTaskWhereItLives(frame, task)} />}
              </View>
              {picking === i && focused === i && hints.length === 0 && (
                <View style={[styles.hints, { backgroundColor: c.raised, borderColor: c.border }]}>
                  <Text variant="small" color="textTertiary" style={styles.hintHead}>Nenhuma tarefa por fazer tem isto</Text>
                </View>
              )}
              {hints.length > 0 && (
                <View style={[styles.hints, { backgroundColor: c.raised, borderColor: c.border }]}>
                  <Text variant="small" color="textTertiary" style={styles.hintHead}>
                    {picking === i ? `Meter aqui uma tarefa que já existe${wide ? ' · ↑↓ e Enter' : ''}` : `Ligar a uma tarefa que já existe${wide ? ' · Tab escolhe a primeira' : ''}`}
                  </Text>
                  {hints.map((t, j) => (
                    <Pressable
                      key={t.id}
                      // No telemóvel, tocar numa sugestão não tira o foco à linha (e escolhe ao levantar o dedo).
                      {...(wide ? { onPressIn: () => link(i, t) } : { onPress: () => link(i, t), onMouseDown: (e: { preventDefault: () => void }) => e.preventDefault() })}
                      onHoverIn={() => picking === i && setHintIdx(j)}
                      accessibilityRole="button"
                      accessibilityLabel={`Ligar a ${t.title}`}
                      style={(state) => [styles.hint, ((state as Hover).hovered || state.pressed || (picking === i && j === Math.min(hintIdx, hints.length - 1))) && { backgroundColor: c.hover }]}>
                      <Icon name="ellipse-outline" size={14} color="textTertiary" />
                      <Text variant="row" numberOfLines={1} style={{ flex: 1 }}>{t.title}</Text>
                      <Text variant="meta" color="textTertiary" numberOfLines={1}>{taskPlace(store, t)}</Text>
                    </Pressable>
                  ))}
                </View>
              )}

                {/* O + e a pega, na margem: só com o rato por cima. */}
                {s.enabled && wide && (
                  <View style={[styles.handles, { top: padTop + (embed ? 8 : 0) + ((style.lineHeight ?? HANDLE) - HANDLE) / 2, opacity: hover === i || s.dragging ? 1 : 0 }]}>
                    <Pressable onPress={() => insertBelow(i)} accessibilityRole="button" accessibilityLabel="Novo bloco por baixo" style={(state) => [styles.handle, ((state as Hover).hovered || state.pressed) && { backgroundColor: c.hover }]}>
                      <Icon name="add" size={20} color="textTertiary" />
                    </Pressable>
                    {grip(
                      <View accessibilityLabel="Arrastar bloco" style={[styles.handle, { cursor: s.dragging ? 'grabbing' : 'grab' } as object]}>
                        <Icon name="reorder-two-outline" size={19} color="textTertiary" />
                      </View>,
                    )}
                  </View>
                )}
                {slash && (
                  <View style={[styles.slash, { backgroundColor: c.raised, borderColor: c.border, ...elevation(3, c) }]}>
                    <Text variant="small" color="textTertiary" style={styles.hintHead}>Blocos</Text>
                    {slash.map((k, j) => {
                      const on = j === Math.min(slashIdx, slash.length - 1);
                      return (
                        <Pressable
                          key={k.kind}
                          onPressIn={() => {
                            skipBlur.current = true;
                            turnInto(i, k.kind);
                          }}
                          onHoverIn={() => setSlashIdx(j)}
                          accessibilityRole="menuitem"
                          accessibilityLabel={k.label}
                          style={[styles.slashItem, on && { backgroundColor: c.hover }]}>
                          <View style={[styles.slashIcon, { borderColor: c.border, backgroundColor: c.bg }]}>
                            {k.icon ? <Icon name={k.icon} size={15} color="textSecondary" /> : <Text variant="control" color="textSecondary">{k.glyph}</Text>}
                          </View>
                          <View style={{ flex: 1 }}>
                            <Text variant="row">{k.label}</Text>
                            <Text variant="small" color="textTertiary">{k.hint}</Text>
                          </View>
                        </Pressable>
                      );
                    })}
                  </View>
                )}
              </View>
            )}
          </ReorderItem>
        );
      })}
      {!wide && web && focused !== null && blocks[focused] && (
        <Portal>
          <BlockBar
            block={blocks[focused]}
            linked={!!taskOf(blocks[focused])}
            picking={picking === focused}
            canUp={prevShown(focused) >= 0}
            canDown={nextShown(focused) >= 0}
            onKind={(k) => setKind(focused, k)}
            onExisting={() => pickExisting(focused)}
            onMove={(d) => move(focused, d)}
            onDone={() => (inputs.current[focused] as unknown as HTMLElement | null)?.blur()}
          />
        </Portal>
      )}
      {/* Tocar por baixo do texto continua a escrever no fim. */}
      <Pressable
        accessible={false}
        onPress={() => focusAt(inputs.current[blocks.length - 1], blocks[blocks.length - 1].text.length)}
        style={{ minHeight: 160 }}
      />
    </View>
  );
}

/**
 * Mete o filho diretamente no <body> (só na web): o ecrã onde a nota vive tem
 * um ancestral com transform e rolável, que faria a barra fixa andar com ele.
 */
function Portal({ children }: { children: ReactNode }) {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { createPortal } = require('react-dom') as { createPortal: (n: ReactNode, t: Element) => ReactNode };
  return <>{createPortal(children, document.body)}</>;
}

/** Quanto o teclado tapa por baixo (a janela visível encolhe, a fixa não). */
function useKeyboardInset() {
  const [inset, setInset] = useState(0);
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const update = () => setInset(Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)));
    update();
    vv.addEventListener('resize', update);
    vv.addEventListener('scroll', update);
    return () => {
      vv.removeEventListener('resize', update);
      vv.removeEventListener('scroll', update);
    };
  }, []);
  return inset;
}

function BarBtn({ label, on, off, onPress, children }: { label: string; on?: boolean; off?: boolean; onPress: () => void; children: ReactNode }) {
  const c = useColors();
  return (
    <Pressable
      onPress={off ? undefined : onPress}
      // Não deixar o toque tirar o foco ao campo (e fechar o teclado).
      {...({ onMouseDown: (e: { preventDefault: () => void }) => e.preventDefault() } as object)}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: !!on, disabled: !!off }}
      style={[styles.barBtn, on && { backgroundColor: c.hover }, off && { opacity: 0.3 }]}>
      {children}
    </Pressable>
  );
}

/**
 * No telemóvel: uma barra por cima do teclado, como a das Notas da Apple, com
 * os tipos de bloco mais usados e subir/descer a linha (no lugar do "/", do
 * + e da pega de arrastar). Os botões não tiram o foco ao campo.
 */
function BlockBar({ block, linked, picking, canUp, canDown, onKind, onExisting, onMove, onDone }: {
  block: Block;
  linked: boolean;
  picking: boolean;
  canUp: boolean;
  canDown: boolean;
  onKind: (k: Kind) => void;
  onExisting: () => void;
  onMove: (dir: -1 | 1) => void;
  onDone: () => void;
}) {
  const c = useColors();
  const bottom = useKeyboardInset();
  const k = block.kind;
  // Uma tarefa da app (ligada) não muda de tipo por aqui: só sobe e desce.
  const lock = linked;
  // Títulos: um toque faz título 1, e cada toque seguinte desce um nível.
  const heading = k === 'h1' ? 'h2' : k === 'h2' ? 'h3' : k === 'h3' ? 'p' : 'h1';
  const tint = (on: boolean) => (on ? 'accentText' : 'textSecondary');
  return (
    <View style={[styles.bar, { bottom, backgroundColor: c.raised, borderTopColor: c.border }]}>
      <BarBtn label="Texto" on={k === 'p'} off={lock} onPress={() => onKind('p')}>
        <Icon name="text-outline" size={20} color={tint(k === 'p' && !picking)} />
      </BarBtn>
      <BarBtn label="Título" on={k[0] === 'h'} off={lock} onPress={() => onKind(heading)}>
        <Text variant="control" color={tint(k[0] === 'h')}>{k[0] === 'h' ? `H${k[1]}` : 'H'}</Text>
      </BarBtn>
      <BarBtn label="Lista" on={k === 'bullet'} off={lock} onPress={() => onKind('bullet')}>
        <Icon name="list-outline" size={21} color={tint(k === 'bullet')} />
      </BarBtn>
      <BarBtn label="Tarefa" on={k === 'check' && !picking && !linked} off={lock} onPress={() => onKind('check')}>
        <Icon name="checkbox-outline" size={20} color={tint(k === 'check' && !picking && !linked)} />
      </BarBtn>
      <BarBtn label="Tarefa que já existe" on={picking} off={lock} onPress={onExisting}>
        <Icon name="link-outline" size={21} color={tint(picking)} />
      </BarBtn>
      <View style={{ flex: 1 }} />
      <BarBtn label="Subir a linha" off={!canUp} onPress={() => onMove(-1)}>
        <Icon name="arrow-up" size={20} color="textSecondary" />
      </BarBtn>
      <BarBtn label="Descer a linha" off={!canDown} onPress={() => onMove(1)}>
        <Icon name="arrow-down" size={20} color="textSecondary" />
      </BarBtn>
      <BarBtn label="Fechar o teclado" onPress={onDone}>
        <Icon name="chevron-down" size={22} color="textSecondary" />
      </BarBtn>
    </View>
  );
}

/** À direita de uma tarefa no texto: quando, onde vive, e abrir. */
function TaskMeta({ task, onOpen }: { task: Task; onOpen: () => void }) {
  const store = useStore();
  const c = useColors();
  const open = !task.is_completed;
  const overdue = !!task.when_date && open && new Date(task.when_date) < new Date(new Date().toDateString());
  const evening = open && task.when_bucket === 'evening';
  const someday = open && task.when_bucket === 'someday';
  const steps = store.checklist_items.filter((s) => s.task_id === task.id);
  const stepsDone = steps.filter((s) => s.is_done).length;
  const whenColor = overdue ? c.danger : c.textSecondary;
  return (
    <View style={styles.meta}>
      {open && task.when_date ? (
        <View style={styles.when}>
          <Icon name={evening ? 'moon-outline' : 'calendar-outline'} size={12} color={overdue ? 'danger' : 'textTertiary'} />
          <Text variant="meta" numberOfLines={1} style={[tabular, { color: whenColor }]}>
            {formatDue(task.when_date, task.has_when_time)}{evening && !task.has_when_time ? ' à noite' : ''}
          </Text>
        </View>
      ) : someday ? (
        <View style={styles.when}>
          <Icon name="archive-outline" size={12} color="textTertiary" />
          <Text variant="meta" color="textTertiary">Um dia</Text>
        </View>
      ) : null}
      {open && task.recurrence ? <Icon name="repeat-outline" size={13} color="textTertiary" /> : null}
      {steps.length > 0 ? (
        <Text variant="meta" color="textTertiary" style={tabular}>{stepsDone}/{steps.length}</Text>
      ) : null}
      {open && <PriorityBadge priority={task.priority} />}
      <Text variant="meta" color="textTertiary" numberOfLines={1} style={{ flexShrink: 1 }}>{taskPlace(store, task)}</Text>
      <Pressable
        onPress={onOpen}
        accessibilityRole="button"
        accessibilityLabel="Abrir a tarefa"
        style={(state) => [styles.open, ((state as Hover).hovered || state.pressed) && { backgroundColor: c.hover }]}>
        <Icon name="arrow-forward" size={13} color="textTertiary" />
      </Pressable>
    </View>
  );
}

const webInput = { outlineStyle: 'none', fieldSizing: 'content', resize: 'none' } as unknown;

const styles = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'flex-start', paddingVertical: 4 },
  heading: { paddingTop: space[5] },
  gutter: { width: 30, alignItems: 'flex-start', justifyContent: 'center' },
  dot: { width: 5, height: 5, borderRadius: 3, marginLeft: 6 },
  quote: { width: 3, alignSelf: 'stretch', borderRadius: 2, marginRight: space[3] },
  input: { flex: 1, padding: 0, paddingTop: 0, paddingBottom: 0, margin: 0, minWidth: 0 },
  done: { textDecorationLine: 'line-through' },
  // A tarefa no texto: uma linha com fundo, como um bloco metido na nota.
  // Com a margem negativa, a caixa fica alinhada com as caixas das outras linhas.
  embed: { alignItems: 'center', marginVertical: 8, marginLeft: -space[3], paddingVertical: 11, paddingLeft: space[3], paddingRight: space[2], borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth },
  // Fixa por cima do teclado (o `bottom` vem da janela visível).
  bar: { position: 'fixed', left: 0, right: 0, zIndex: 50, flexDirection: 'row', alignItems: 'center', gap: 2, height: 46, paddingHorizontal: space[2], borderTopWidth: StyleSheet.hairlineWidth } as object,
  barBtn: { width: 42, height: 38, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
  lifted: { borderRadius: radius.sm },
  // Na margem, bem fora do bloco: o + e a pega, do tamanho de um botão.
  handles: { position: 'absolute', left: -84, flexDirection: 'row', alignItems: 'center', gap: 4, height: HANDLE },
  handle: { width: HANDLE, height: HANDLE, borderRadius: radius.button, alignItems: 'center', justifyContent: 'center' },
  slash: { position: 'absolute', top: '100%', left: 0, width: 280, marginTop: 2, padding: 4, borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth },
  slashItem: { flexDirection: 'row', alignItems: 'center', gap: space[3], minHeight: 40, paddingHorizontal: space[2], borderRadius: radius.sm },
  slashIcon: { width: 28, height: 28, borderRadius: 6, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  meta: { flexDirection: 'row', alignItems: 'center', gap: space[3], marginLeft: space[4], maxWidth: '55%' },
  when: { flexDirection: 'row', alignItems: 'center', gap: 5, flexShrink: 0 },
  open: { width: 24, height: 24, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
  hints: { marginLeft: 30, marginTop: 2, marginBottom: space[2], padding: 4, borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth },
  hintHead: { paddingHorizontal: space[2], paddingTop: 4, paddingBottom: 2 },
  hint: { flexDirection: 'row', alignItems: 'center', gap: space[2], minHeight: 32, paddingHorizontal: space[2], borderRadius: radius.sm },
});
