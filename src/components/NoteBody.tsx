import { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type Ref } from 'react';
import { Platform, Pressable, StyleSheet, TextInput, View, type TextInputInstance, type TextInputKeyPressEvent, type TextStyle } from 'react-native';

import { Checkbox, PriorityBadge } from '@/components/tasks';
import { formatDue } from '@/lib/dates';
import { continuation, isList, linkedTaskIds, parseLine, serialize, type Block } from '@/lib/markdown';
import { useStore } from '@/lib/store';
import { ordered, rangeText, replaceRange, type NoteRange, type Pos } from '@/lib/noteRange';
import type { Note, Task } from '@/lib/types';
import { webData } from '@/lib/web';
import { elevation, radius, space, tabular, type TypeScale } from '@/theme/tokens';
import { useColors, useType } from '@/theme/theme';
import { Icon, Text, useToast, type IconName } from '@/ui';

import { ReorderItem, useReorder } from './Reorder';

import { openTaskWhereItLives, taskPlace } from './Search';
import { useFrame } from './editing';
import { caretAt, offsetAt, SelectedText } from './noteSelection';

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

/** O campo de uma linha, como o browser o vê. */
const field = (input: TextInputInstance | null | undefined) => (input ?? null) as unknown as HTMLTextAreaElement | null;
/** O que se copia de uma nota para outra leva a ligação às tarefas, à parte do texto simples. */
const CLIP = 'application/x-palo-note';
/** As tarefas que nasceram numa nota e saíram dela ao cortar: ao colar, voltam a ser da nota onde ficarem. */
const detached = new Set<string>();
/** Até onde anda o cursor com as setas, dentro de uma linha: uma letra ou uma palavra. */
const stepLeft = (s: string, at: number, word: boolean) => (word ? s.slice(0, at).replace(/[^\s]*\s*$/u, '').length : at - ([...s.slice(0, at)].pop()?.length ?? 0));
const stepRight = (s: string, at: number, word: boolean) => (word ? s.length - s.slice(at).replace(/^[^\s]*\s*/u, '').length : at + ([...s.slice(at)][0]?.length ?? 0));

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
 *
 * Como cada linha é um campo, o browser só seleciona dentro de uma. Quando a
 * seleção passa de uma linha para outra (a arrastar, com ⇧ ou com ⌘A), é a
 * nota que a guarda, a pinta e trata do que se faz com ela.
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
  // A seleção que apanha várias linhas: onde começou e onde vai.
  const root = useRef<unknown>(null);
  const [span, setSpan] = useState<{ a: Pos; b: Pos } | null>(null);
  // O último pedaço apagado, para o ⌘Z enquanto não se escrever mais nada.
  const undo = useRef<{ body: string; restore: () => void } | null>(null);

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

  // O texto pode mudar por fora (outro computador) com a seleção feita.
  const clamp = (p: Pos): Pos => ({ i: p.i, at: Math.min(p.at, blocks[p.i].text.length) });
  const range: NoteRange | null = span && span.a.i < blocks.length && span.b.i < blocks.length ? ordered(clamp(span.a), clamp(span.b)) : null;
  /** Seleciona de `a` a `b`: numa só linha é a seleção do próprio campo. */
  const select = (a: Pos, b: Pos) => {
    if (a.i !== b.i) return setSpan({ a, b });
    setSpan(null);
    const el = field(inputs.current[a.i]);
    el?.focus({ preventScroll: true });
    el?.setSelectionRange(Math.min(a.at, b.at), Math.max(a.at, b.at), b.at < a.at ? 'backward' : 'forward');
  };
  /** A linha e a posição mais perto de um ponto do ecrã. */
  const posAt = (x: number, y: number): Pos | null => {
    let best: { i: number; far: number } | null = null;
    for (let i = 0; i < blocks.length; i++) {
      const r = field(inputs.current[i])?.getBoundingClientRect();
      if (!r) continue;
      const far = y < r.top ? r.top - y : y > r.bottom ? y - r.bottom : 0;
      if (!best || far < best.far) best = { i, far };
    }
    return best && { i: best.i, at: offsetAt(field(inputs.current[best.i])!, x, y) };
  };
  /** Troca um pedaço da nota por outro texto, e deixa desfazê-lo. */
  const overwrite = (r: NoteRange, text: string, message?: string) => {
    const next = replaceRange(lines, r, text, { isTask: (i) => !!taskOf(blocks[i]), isHidden: (i) => hidden[i] });
    const body = next.lines.join('\n');
    const still = new Set(linkedTaskIds(body));
    // As tarefas que saem da nota continuam na app.
    const out = next.removed.filter((id) => !still.has(id) && store.tasks.find((t) => t.id === id)?.note_id === note.id);
    for (const id of out) {
      detached.add(id);
      store.updateTask(id, { note_id: null });
    }
    for (const t of next.renamed) store.updateTask(t.id, { title: t.to });
    const before = note.body;
    const restore = () => {
      undo.current = null;
      for (const id of out) {
        detached.delete(id);
        store.updateTask(id, { note_id: note.id });
      }
      for (const t of next.renamed) store.updateTask(t.id, { title: t.from });
      store.updateNote(note.id, { body: before });
    };
    setSpan(null);
    commit(next.lines, next.caret);
    undo.current = { body, restore };
    if (message) toast(message, { label: 'Desfazer', onPress: restore });
  };
  /** Colar o que veio de uma nota: liga as tarefas que existem e que ainda não estão aqui. */
  const relink = (text: string, r: NoteRange) => {
    const used = new Set(linkedTaskIds([...lines.slice(0, r.from.i), ...lines.slice(r.to.i + 1)].join('\n')));
    return text
      .split('\n')
      .map((line) => {
        const b = parseLine(line);
        if (!b.taskId) return line;
        const task = taskOf(b);
        if (!task || used.has(task.id)) return serialize({ ...b, taskId: null });
        used.add(task.id);
        if (detached.delete(task.id)) store.updateTask(task.id, { note_id: note.id });
        return serialize({ ...b, text: task.title, checked: task.is_completed });
      })
      .join('\n');
  };
  const caret = (i: number) => {
    if (web) {
      const el = inputs.current[i] as unknown as HTMLTextAreaElement | null;
      return { start: el?.selectionStart ?? 0, end: el?.selectionEnd ?? 0 };
    }
    return selection.current[i] ?? { start: blocks[i].text.length, end: blocks[i].text.length };
  };
  const nativeRange = (): NoteRange | null => {
    const i = inputs.current.findIndex((x) => x && field(x) === document.activeElement);
    return i < 0 || !blocks[i] ? null : { from: { i, at: caret(i).start }, to: { i, at: caret(i).end } };
  };
  /** Onde começou a seleção do campo onde se está, e onde vai. */
  const nativeSpan = () => {
    const r = nativeRange();
    if (!r) return null;
    return field(inputs.current[r.from.i])!.selectionDirection === 'backward' ? { a: r.to, b: r.from } : { a: r.from, b: r.to };
  };

  // O rato e a área de transferência ouvem-se uma vez; leem daqui o que é de agora.
  const latest = useRef({ lines, hidden, span, range, select, posAt, overwrite, relink, nativeRange, nativeSpan });
  useLayoutEffect(() => {
    latest.current = { lines, hidden, span, range, select, posAt, overwrite, relink, nativeRange, nativeSpan };
  });
  useEffect(() => {
    const el = root.current as HTMLElement | null;
    if (!web || !el) return;
    // `own`: começou dentro de um campo, e aí o browser já seleciona a linha.
    let drag: { from: Pos; own: boolean; x: number; y: number } | null = null;
    let frameId = 0;
    const extend = () => {
      const to = drag && latest.current.posAt(drag.x, drag.y);
      if (!drag || !to) return;
      if (to.i !== drag.from.i || !drag.own) latest.current.select(drag.from, to);
      else setSpan(null);
    };
    // Perto de cima ou de baixo, a nota anda sozinha.
    const scroller = () => {
      let p = el.parentElement;
      while (p && !(p.scrollHeight > p.clientHeight && /auto|scroll/.test(getComputedStyle(p).overflowY))) p = p.parentElement;
      return p;
    };
    const scroll = (box: HTMLElement | null) => {
      if (!drag || !box) return;
      const r = box.getBoundingClientRect();
      const by = drag.y < r.top + 32 ? drag.y - r.top - 32 : drag.y > r.bottom - 32 ? drag.y - r.bottom + 32 : 0;
      const was = box.scrollTop;
      if (by) box.scrollTop += Math.max(-18, Math.min(18, by / 2));
      if (box.scrollTop !== was) extend();
      frameId = requestAnimationFrame(() => scroll(box));
    };
    const stop = () => {
      drag = null;
      cancelAnimationFrame(frameId);
    };
    const down = (e: MouseEvent) => {
      const target = e.target as Element;
      if (e.button !== 0 || target.closest('[role=button],[role=checkbox],[role=menuitem],[data-note-skip]')) return;
      const { posAt, select, span, nativeSpan } = latest.current;
      const at = posAt(e.clientX, e.clientY);
      if (!at) return;
      const own = target instanceof HTMLTextAreaElement;
      const from = e.shiftKey ? (span ?? nativeSpan())?.a : undefined;
      if (from && (span || from.i !== at.i || !own)) {
        // ⇧ e clicar estica a seleção até ali.
        e.preventDefault();
        select(from, at);
        drag = { from, own: false, x: e.clientX, y: e.clientY };
      } else {
        setSpan(null);
        if (!own) {
          // Entre as linhas, na margem ou por baixo do texto.
          e.preventDefault();
          select(at, at);
        }
        drag = { from: from ?? at, own, x: e.clientX, y: e.clientY };
      }
      cancelAnimationFrame(frameId);
      scroll(scroller());
    };
    const move = (e: MouseEvent) => {
      if (!drag) return;
      if (!(e.buttons & 1)) return stop();
      if (e.clientX === drag.x && e.clientY === drag.y) return;
      drag.x = e.clientX;
      drag.y = e.clientY;
      extend();
    };
    const copy = (e: ClipboardEvent) => {
      const { lines, hidden, range, overwrite } = latest.current;
      if (!range) return;
      e.preventDefault();
      e.clipboardData?.setData('text/plain', rangeText(lines, range, (i) => hidden[i]));
      e.clipboardData?.setData(CLIP, rangeText(lines, range, (i) => hidden[i], true));
      if (e.type === 'cut') overwrite(range, '', 'Texto cortado');
    };
    const paste = (e: ClipboardEvent) => {
      const { range, nativeRange, overwrite, relink } = latest.current;
      const linked = e.clipboardData?.getData(CLIP);
      const at = range ?? (linked ? nativeRange() : null);
      const text = (linked || e.clipboardData?.getData('text/plain') || '').replace(/\r\n?/g, '\n');
      if (!at || !text) return;
      e.preventDefault();
      overwrite(at, linked ? relink(text, at) : text, range ? 'Texto substituído' : undefined);
    };
    // Escrever por cima da seleção, venha o texto do teclado, dos emojis ou do ditado.
    const input = (e: InputEvent) => {
      const { range, overwrite } = latest.current;
      if (!range || e.isComposing || !e.data || !/^insert(Text|ReplacementText)$/.test(e.inputType)) return;
      e.preventDefault();
      overwrite(range, e.data, 'Texto substituído');
    };
    // No WebKit, "Copiar" só está ligado sem seleção no campo se a página disser que copia.
    const can = (e: Event) => latest.current.range && e.preventDefault();
    el.addEventListener('mousedown', down);
    document.addEventListener('mousemove', move);
    document.addEventListener('mouseup', stop);
    el.addEventListener('copy', copy);
    el.addEventListener('cut', copy);
    el.addEventListener('paste', paste);
    el.addEventListener('beforeinput', input);
    el.addEventListener('beforecopy', can);
    el.addEventListener('beforecut', can);
    return () => {
      stop();
      el.removeEventListener('mousedown', down);
      document.removeEventListener('mousemove', move);
      document.removeEventListener('mouseup', stop);
      el.removeEventListener('copy', copy);
      el.removeEventListener('cut', copy);
      el.removeEventListener('paste', paste);
      el.removeEventListener('beforeinput', input);
      el.removeEventListener('beforecopy', can);
      el.removeEventListener('beforecut', can);
    };
  }, []);

  /** Para onde vai a ponta da seleção com uma tecla. */
  const travel = (p: Pos, k: string, word: boolean, far: boolean): Pos => {
    const text = blocks[p.i].text;
    const up = prevShown(p.i);
    const down = nextShown(p.i);
    const start = { i: nextShown(-1), at: 0 };
    const last = prevShown(blocks.length);
    const end = { i: last, at: blocks[last].text.length };
    if (k === 'Home') return far ? start : { i: p.i, at: 0 };
    if (k === 'End') return far ? end : { i: p.i, at: text.length };
    if (k === 'ArrowLeft') return p.at > 0 ? { i: p.i, at: stepLeft(text, p.at, word) } : up < 0 ? p : { i: up, at: blocks[up].text.length };
    if (k === 'ArrowRight') return p.at < text.length ? { i: p.i, at: stepRight(text, p.at, word) } : down < 0 ? p : { i: down, at: 0 };
    if (far) return k === 'ArrowUp' ? start : end;
    const el = field(inputs.current[p.i])!;
    const c = caretAt(el, p.at);
    if (k === 'ArrowUp') {
      if (!c.first) return { i: p.i, at: offsetAt(el, c.x, c.y - c.line) };
      return up < 0 ? start : { i: up, at: offsetAt(field(inputs.current[up])!, c.x, Infinity) };
    }
    if (!c.last) return { i: p.i, at: offsetAt(el, c.x, c.y + c.line) };
    return down < 0 ? end : { i: down, at: offsetAt(field(inputs.current[down])!, c.x, -Infinity) };
  };
  /** As teclas da seleção de várias linhas. Devolve se a tecla já está tratada. */
  const spanKey = (e: TextInputKeyPressEvent): boolean => {
    const n = e.nativeEvent as unknown as KeyboardEvent;
    const k = n.key;
    const cmd = n.metaKey || n.ctrlKey;
    if (n.isComposing) return false;
    if (cmd && !n.altKey && !n.shiftKey && k.toLowerCase() === 'z' && undo.current?.body === note.body) {
      e.preventDefault();
      undo.current.restore();
      return true;
    }
    if (cmd && !n.altKey && k.toLowerCase() === 'a') {
      const a = nextShown(-1);
      const b = prevShown(blocks.length);
      if (a === b) return false;
      e.preventDefault();
      setSpan({ a: { i: a, at: 0 }, b: { i: b, at: blocks[b].text.length } });
      return true;
    }
    const arrow = /^(Arrow(Up|Down|Left|Right)|Home|End)$/.test(k);
    if (arrow && n.shiftKey) {
      const now = range && span ? { a: clamp(span.a), b: clamp(span.b) } : nativeSpan();
      if (!now) return false;
      const sideways = k === 'ArrowLeft' || k === 'ArrowRight';
      // No Mac, ⌘ com as setas para os lados vai ao início e ao fim da linha.
      const to = sideways && n.metaKey ? travel(now.b, k === 'ArrowLeft' ? 'Home' : 'End', false, false) : travel(now.b, k, n.altKey || n.ctrlKey, cmd);
      // Dentro da mesma linha, o browser faz melhor.
      if (!range && to.i === now.a.i) return false;
      e.preventDefault();
      select(now.a, to);
      field(inputs.current[to.i])?.scrollIntoView({ block: 'nearest' });
      return true;
    }
    if (!range) return false;
    if (k === 'Backspace' || k === 'Delete') {
      e.preventDefault();
      overwrite(range, '', 'Texto apagado');
    } else if (k === 'Enter') {
      e.preventDefault();
      overwrite(range, '\n', 'Texto substituído');
    } else if (k === 'Dead' || k === 'Process') {
      // Um acento: sai o texto, e o campo onde fica o cursor compõe a letra.
      overwrite(range, '', 'Texto substituído');
    } else if (arrow || k === 'Escape') {
      e.preventDefault();
      const to = k === 'Escape' && span ? clamp(span.b) : k === 'ArrowLeft' || k === 'ArrowUp' || k === 'Home' ? range.from : range.to;
      select(to, to);
    }
    return true;
  };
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
    return hits.slice(0, pick ? 7 : 4);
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
    const q = focused === i && b && !range ? slashQuery(b) : null;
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
  /** O + à esquerda: um bloco novo por baixo, já com o menu aberto. */
  const insertBelow = (i: number) => {
    setSlashIdx(0);
    commit([...lines.slice(0, i + 1), '/', ...lines.slice(i + 1)], { i: i + 1, at: 1 });
  };

  const change = (i: number, text: string) => {
    const b = blocks[i];
    setSpan(null);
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
    if (web && spanKey(e)) return;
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
    // Mudar de janela não desfaz a seleção; sair da linha, sim.
    if (web && document.activeElement !== field(inputs.current[i])) setSpan(null);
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
    <View ref={(n) => { root.current = n; }} {...(range ? webData({ noteRange: '1' }) : {})}>
      {blocks.map((b, i) => {
        if (hidden[i]) return null;
        const task = taskOf(b);
        const done = b.kind === 'check' && (task ? task.is_completed : b.checked);
        const style = variantOf(b, type);
        const gutter = { height: style.lineHeight };
        const embed = b.kind === 'check' && !!task;
        const hints = focused === i && !range ? suggest(i) : [];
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
                  placeholder={picking === i ? 'Procurar uma tarefa…' : (lines.length === 1 && i === 0) || (focused === i && !range && !b.text && b.kind === 'p') ? 'Escreve, ou carrega em / para inserir um bloco' : undefined}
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
                {/* Depois do campo, para o poder medir; o zIndex pinta-a por trás do texto. */}
                {range && i >= range.from.i && i <= range.to.i && (
                  <SelectedText inputs={inputs} i={i} start={i === range.from.i ? range.from.at : 0} end={i === range.to.i ? range.to.at : b.text.length} newline={i < range.to.i} />
                )}
                {embed && task && <TaskMeta task={task} onOpen={() => openTaskWhereItLives(frame, task)} />}
              </View>
              {picking === i && focused === i && hints.length === 0 && (
                <View {...webData({ noteSkip: '1' })} style={[styles.hints, { backgroundColor: c.raised, borderColor: c.border }]}>
                  <Text variant="small" color="textTertiary" style={styles.hintHead}>Nenhuma tarefa por fazer tem isto</Text>
                </View>
              )}
              {hints.length > 0 && (
                <View {...webData({ noteSkip: '1' })} style={[styles.hints, { backgroundColor: c.raised, borderColor: c.border }]}>
                  <Text variant="small" color="textTertiary" style={styles.hintHead}>
                    {picking === i ? 'Meter aqui uma tarefa que já existe · ↑↓ e Enter' : 'Ligar a uma tarefa que já existe · Tab escolhe a primeira'}
                  </Text>
                  {hints.map((t, j) => (
                    <Pressable
                      key={t.id}
                      onPressIn={() => link(i, t)}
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
                {s.enabled && (
                  <View {...webData({ noteSkip: '1' })} style={[styles.handles, { top: padTop + (embed ? 8 : 0) + ((style.lineHeight ?? HANDLE) - HANDLE) / 2, opacity: hover === i || s.dragging ? 1 : 0 }]}>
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
                  <View {...webData({ noteSkip: '1' })} style={[styles.slash, { backgroundColor: c.raised, borderColor: c.border, ...elevation(3, c) }]}>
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
      {/* Tocar por baixo do texto continua a escrever no fim. */}
      <Pressable
        accessible={false}
        onPress={() => {
          const last = prevShown(blocks.length);
          if (!range && last >= 0) focusAt(inputs.current[last], blocks[last].text.length);
        }}
        style={{ minHeight: 160 }}
      />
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
