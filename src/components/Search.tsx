import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, Pressable, Text as Span, ScrollView, StyleSheet, View } from 'react-native';

import { formatDue, relativeAge } from '@/lib/dates';
import { areaOf, folderIcon } from '@/lib/folders';
import { inList, listName, listPath, type SystemList } from '@/lib/lists';
import { parseQuickAdd } from '@/lib/quickAdd';
import { rememberRecent, useRecent, type Recent } from '@/lib/recent';
import { live, noteTitle, useStore, type Data } from '@/lib/store';
import { useTaskActions } from '@/lib/taskActions';
import { ParaCategory, type Folder, type Note, type Task } from '@/lib/types';
import { radius, space } from '@/theme/tokens';
import { useColors } from '@/theme/theme';
import { Field, Icon, Sheet, Text, Touchable, useIsWide, type IconName } from '@/ui';

import { FolderGlyph } from './FolderLook';
import { useFrame } from './editing';

// ── Procurar sem ligar a acentos nem a maiúsculas ───────────────────────────

/** "Divisão" → "divisao". */
const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/**
 * O mesmo, mas letra a letra e com o mesmo comprimento do original, para se
 * poder pintar a parte encontrada no texto como ele está escrito.
 */
function foldKeep(s: string) {
  let out = '';
  for (const ch of s) {
    const f = fold(ch);
    out += f.length === ch.length ? f : ch;
  }
  return out;
}

/** Os pedaços de `text` que batem com alguma das palavras. */
function ranges(text: string, words: string[]): [number, number][] {
  const hay = foldKeep(text);
  const found: [number, number][] = [];
  for (const w of words) {
    let i = hay.indexOf(w);
    while (i !== -1) {
      found.push([i, i + w.length]);
      i = hay.indexOf(w, i + w.length);
    }
  }
  found.sort((a, b) => a[0] - b[0]);
  const merged: [number, number][] = [];
  for (const r of found) {
    const last = merged[merged.length - 1];
    if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]);
    else merged.push([...r]);
  }
  return merged;
}

/** O texto de uma nota sem a sintaxe de markdown: títulos, listas, caixas, negrito. */
const plain = (md: string) =>
  md
    .split('\n')
    .map((l) => l.replace(/^\s*(#{1,6}\s+|[-*+]\s+\[[ xX]\]\s*|[-*+]\s+|\d+\.\s+|>\s*)/, '').replace(/(\*\*|__|`|~~)/g, ''))
    .join('\n')
    .trim();

/** Um bocado de texto à volta da primeira palavra encontrada. */
function excerpt(text: string, words: string[], room = 48) {
  const flat = text.replace(/\s+/g, ' ').trim();
  const hay = foldKeep(flat);
  const at = Math.min(...words.map((w) => hay.indexOf(w)).filter((i) => i >= 0));
  if (!Number.isFinite(at)) return flat.slice(0, room * 2);
  const start = Math.max(0, at - room);
  const end = Math.min(flat.length, at + room * 2);
  return `${start > 0 ? '…' : ''}${flat.slice(start, end).trim()}${end < flat.length ? '…' : ''}`;
}

/** O texto com a parte encontrada realçada. */
function Marked({ text, words, ...props }: { text: string; words: string[] } & React.ComponentProps<typeof Text>) {
  const c = useColors();
  const parts = ranges(text, words);
  if (!parts.length) return <Text {...props}>{text}</Text>;
  const out: React.ReactNode[] = [];
  let at = 0;
  parts.forEach(([a, b], i) => {
    if (a > at) out.push(text.slice(at, a));
    out.push(
      // Um pedaço dentro do texto: herda o tamanho, só muda o fundo.
      <Span key={i} style={{ backgroundColor: `${c.accent.slice(0, 7)}4D`, color: c.text, borderRadius: 3 }}>
        {text.slice(a, b)}
      </Span>,
    );
    at = b;
  });
  if (at < text.length) out.push(text.slice(at));
  return <Text {...props}>{out}</Text>;
}

// ── Resultados ──────────────────────────────────────────────────────────────

type Kind = 'task' | 'folder' | 'note';
type Filter = 'all' | Kind;
type Hit =
  | { kind: 'task'; task: Task; score: number; where?: { label: string; text: string } }
  | { kind: 'folder'; folder: Folder; score: number; where?: { label: string; text: string } }
  | { kind: 'note'; note: Note; score: number; where?: { label: string; text: string } };

const kindName: Record<Kind, string> = { task: 'Tarefas', folder: 'Projetos e áreas', note: 'Notas' };
const filters: { key: Filter; label: string }[] = [
  { key: 'all', label: 'Tudo' },
  { key: 'task', label: 'Tarefas' },
  { key: 'folder', label: 'Projetos' },
  { key: 'note', label: 'Notas' },
];

/**
 * Quão bem um campo bate: 0 se o título começa pela pesquisa, 1 se a tem, 2 se
 * todas as palavras estão no título, 3 se só noutro sítio. -1: não bate.
 */
function scoreTitle(title: string, q: string, words: string[]) {
  const t = fold(title);
  if (t.startsWith(q)) return 0;
  if (t.includes(q)) return 1;
  if (words.every((w) => t.includes(w))) return 2;
  return -1;
}
const hasAll = (text: string, words: string[]) => {
  const t = fold(text);
  return words.every((w) => t.includes(w));
};

function search(data: Data, query: string, includeDone: boolean): Hit[] {
  const q = fold(query.trim()).replace(/\s+/g, ' ');
  const words = q.split(' ').filter(Boolean);
  if (!words.length) return [];
  const hits: Hit[] = [];

  for (const folder of live(data.folders)) {
    if (folder.category === ParaCategory.Resources) continue;
    if (folder.completed_at && !includeDone) continue;
    const s = scoreTitle(folder.name, q, words);
    if (s >= 0) hits.push({ kind: 'folder', folder, score: s });
    else if (folder.notes && hasAll(folder.notes, words)) hits.push({ kind: 'folder', folder, score: 3, where: { label: 'Na descrição', text: folder.notes } });
  }

  for (const task of data.tasks) {
    if (task.deleted_at || (task.is_completed && !includeDone)) continue;
    const s = scoreTitle(task.title, q, words);
    if (s >= 0) {
      hits.push({ kind: 'task', task, score: s });
      continue;
    }
    if (task.notes && hasAll(task.notes, words)) {
      hits.push({ kind: 'task', task, score: 3, where: { label: 'Nas notas', text: task.notes } });
      continue;
    }
    const step = data.checklist_items.find((i) => i.task_id === task.id && hasAll(i.title, words));
    if (step) hits.push({ kind: 'task', task, score: 3, where: { label: 'Num passo', text: step.title } });
  }

  for (const note of live(data.notes)) {
    const s = scoreTitle(noteTitle(note), q, words);
    if (s >= 0) hits.push({ kind: 'note', note, score: s });
    else if (hasAll(note.body, words)) hits.push({ kind: 'note', note, score: 3, where: { label: 'No texto', text: plain(note.body) } });
  }

  const done = (h: Hit) => (h.kind === 'task' ? h.task.is_completed : h.kind === 'folder' ? !!h.folder.completed_at : false);
  const updated = (h: Hit) => (h.kind === 'task' ? h.task.updated_at : h.kind === 'folder' ? h.folder.updated_at : h.note.updated_at);
  return hits.sort((a, b) => a.score - b.score || Number(done(a)) - Number(done(b)) || updated(b).localeCompare(updated(a)));
}

const hitKey = (h: Hit) => (h.kind === 'task' ? h.task.id : h.kind === 'folder' ? h.folder.id : h.note.id);

/** Vai para a lista ou o projeto onde a tarefa vive e abre-a lá. */
export function openTaskWhereItLives(frame: ReturnType<typeof useFrame>, t: Task) {
  const list = (['today', 'upcoming', 'inbox', 'logbook'] as SystemList[]).find((l) => inList(t, l));
  router.navigate((t.folder_id ? `/folder/${t.folder_id}` : listPath[list ?? 'inbox']) as never);
  frame.select([t.id]);
  setTimeout(() => frame.open(t.id), 50);
}

// ── As linhas que se escolhem com ↑↓ ────────────────────────────────────────

type Row =
  | { type: 'hit'; hit: Hit }
  | { type: 'more'; kind: Kind; count: number }
  | { type: 'go'; label: string; icon: IconName; href: string }
  | { type: 'new'; label: string; icon: IconName; make: 'task' | 'note' }
  | { type: 'create'; title: string };

const places: { label: string; icon: IconName; href: string }[] = [
  { label: 'Painel', icon: 'grid-outline', href: '/dashboard' },
  { label: listName.inbox, icon: 'file-tray-outline', href: listPath.inbox },
  { label: listName.today, icon: 'star-outline', href: listPath.today },
  { label: listName.upcoming, icon: 'calendar-outline', href: listPath.upcoming },
  { label: 'Notas', icon: 'document-text-outline', href: '/notes' },
  { label: listName.logbook, icon: 'checkmark-done-circle-outline', href: listPath.logbook },
];

const perGroup = 5;

/** ⌘K: procurar em tarefas, pastas e notas; sem texto, o que se abriu há pouco e os atalhos. */
export function SearchPalette() {
  const frame = useFrame();
  const store = useStore();
  const actions = useTaskActions();
  const recent = useRecent();
  const wide = useIsWide();
  const c = useColors();
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const [filter, setFilter] = useState<Filter>('all');
  const [includeDone, setIncludeDone] = useState(false);
  const open = frame.searchOpen;
  const close = () => {
    frame.setSearchOpen(false);
    setQuery('');
    setActive(0);
    setFilter('all');
  };

  const words = fold(query.trim()).split(/\s+/).filter(Boolean);
  const hits = search(store, query, includeDone);
  const counts: Record<Kind, number> = { task: 0, folder: 0, note: 0 };
  hits.forEach((h) => counts[h.kind]++);

  // As linhas, pela ordem do ecrã: com texto, os grupos; sem texto, recentes, ir para e ações.
  const sections: { title?: string; rows: Row[] }[] = [];
  if (words.length) {
    if (filter === 'all') {
      (['task', 'folder', 'note'] as Kind[]).forEach((kind) => {
        const mine = hits.filter((h) => h.kind === kind);
        if (!mine.length) return;
        const rows: Row[] = mine.slice(0, perGroup).map((hit) => ({ type: 'hit', hit }));
        if (mine.length > perGroup) rows.push({ type: 'more', kind, count: mine.length - perGroup });
        sections.push({ title: kindName[kind], rows });
      });
    } else {
      const mine = hits.filter((h) => h.kind === filter).slice(0, 60);
      if (mine.length) sections.push({ rows: mine.map((hit) => ({ type: 'hit', hit })) });
    }
    if (!hits.length) sections.push({ rows: [{ type: 'create', title: query.trim() }] });
  } else {
    const rows = recent
      .map((r): Row | null => {
        const hit = recentHit(store, r);
        return hit ? { type: 'hit', hit } : null;
      })
      .filter((r): r is Row => !!r)
      .slice(0, 5);
    if (rows.length) sections.push({ title: 'Recentes', rows });
    sections.push({ title: 'Ir para', rows: places.map((p) => ({ type: 'go', ...p })) });
    sections.push({
      title: 'Ações',
      rows: [
        { type: 'new', label: 'Nova tarefa', icon: 'add', make: 'task' },
        { type: 'new', label: 'Nova nota', icon: 'add', make: 'note' },
      ],
    });
  }
  const flat = sections.flatMap((s) => s.rows);
  const current = Math.min(active, flat.length - 1);
  const chosen = flat[current];
  const chosenHit = chosen?.type === 'hit' ? chosen.hit : null;

  const goToTask = (t: Task) => openTaskWhereItLives(frame, t);

  const pick = (row: Row | undefined) => {
    if (!row) return;
    if (row.type === 'more') {
      setFilter(row.kind);
      setActive(0);
      return;
    }
    close();
    if (row.type === 'hit') {
      const h = row.hit;
      rememberRecent({ kind: h.kind, id: hitKey(h) });
      if (h.kind === 'task') goToTask(h.task);
      else if (h.kind === 'folder') router.navigate(`/folder/${h.folder.id}`);
      else router.navigate(`/note/${h.note.id}`);
    } else if (row.type === 'go') router.navigate(row.href as never);
    else if (row.type === 'new' && row.make === 'task') frame.open(store.addTask(frame.defaults).id, { discardIfEmpty: true });
    else if (row.type === 'new') router.navigate(`/note/${store.addNote().id}`);
    else if (row.type === 'create') {
      const parsed = parseQuickAdd(row.title, live(store.folders));
      const task = store.addTask({ ...parsed, title: parsed.title || row.title });
      rememberRecent({ kind: 'task', id: task.id });
      goToTask(task);
    }
  };

  const completeChosen = () => {
    if (chosenHit?.kind !== 'task') return;
    if (!chosenHit.task.is_completed) frame.linger(chosenHit.task.id);
    actions.complete([chosenHit.task.id]);
  };

  const cycleFilter = (step: number) => {
    const i = filters.findIndex((f) => f.key === filter);
    setFilter(filters[(i + step + filters.length) % filters.length].key);
    setActive(0);
  };

  const showPreview = wide && words.length > 0 && hits.length > 0;
  let index = -1;

  return (
    <Sheet float={Platform.OS === 'web'} open={open} onClose={close} width={showPreview || words.length ? 780 : 600}>
      <View style={[styles.head, { paddingTop: wide ? space[3] : space[2] }]}>
        <Icon name="search" size={18} color="textTertiary" />
        <Field
          bare
          autoFocus
          value={query}
          onChangeText={(v) => {
            setQuery(v);
            setActive(0);
          }}
          placeholder="Procurar ou ir para…"
          onSubmitEditing={() => pick(chosen)}
          onKeyPress={(e) => {
            const ev = e.nativeEvent as unknown as KeyboardEvent;
            const k = ev.key;
            if (k === 'ArrowDown') {
              e.preventDefault();
              setActive(Math.min(flat.length - 1, current + 1));
            } else if (k === 'ArrowUp') {
              e.preventDefault();
              setActive(Math.max(0, current - 1));
            } else if (k === 'Escape') close();
            else if (k === 'Tab' && words.length) {
              e.preventDefault();
              cycleFilter(ev.shiftKey ? -1 : 1);
            } else if (k === 'Enter' && (ev.metaKey || ev.ctrlKey)) {
              e.preventDefault();
              completeChosen();
            }
          }}
          style={{ flex: 1, fontSize: 17 }}
        />
      </View>

      {words.length > 0 && (
        <View style={styles.filters}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips} style={{ flex: 1 }}>
            {filters.map((f) => {
              const on = f.key === filter;
              const n = f.key === 'all' ? hits.length : counts[f.key];
              return (
                <Pressable
                  key={f.key}
                  onPress={() => {
                    setFilter(f.key);
                    setActive(0);
                  }}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: on }}
                  style={(state) => [
                    styles.chip,
                    on ? { backgroundColor: c.text, borderColor: c.text } : { borderColor: (state as { hovered?: boolean }).hovered ? c.borderHover : c.border },
                  ]}>
                  <Text variant="control" style={{ color: on ? c.raised : c.textSecondary }}>
                    {f.label} {n}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
          <Pressable onPress={() => setIncludeDone((v) => !v)} accessibilityRole="checkbox" accessibilityState={{ checked: includeDone }} style={styles.toggle}>
            <Icon name={includeDone ? 'checkbox' : 'square-outline'} size={15} color={includeDone ? 'accent' : 'textTertiary'} />
            <Text variant="meta" color="textTertiary">Concluídas</Text>
          </Pressable>
        </View>
      )}
      <View style={[styles.rule, { backgroundColor: c.separator }]} />

      <View style={[styles.body, wide && { height: 420 }]}>
        <ScrollView style={[{ flex: 1 }, !wide && { maxHeight: 460 }]} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: space[2] }}>
          {sections.map((s, si) => (
            <View key={si}>
              {s.title ? <Text variant="label" color="textTertiary" style={styles.groupTitle}>{s.title}</Text> : null}
              {s.rows.map((row) => {
                index += 1;
                const i = index;
                return <RowView key={rowKey(row)} row={row} words={words} selected={i === current} compact={showPreview} onHover={() => setActive(i)} onPress={() => pick(row)} />;
              })}
            </View>
          ))}
        </ScrollView>
        {showPreview && (
          <View style={[styles.preview, { borderLeftColor: c.separator }]}>
            {chosenHit ? <Preview hit={chosenHit} words={words} /> : null}
          </View>
        )}
      </View>

      {wide && (
        <View style={[styles.foot, { borderTopColor: c.separator }]}>
          <Text variant="small" color="textTertiary">↑↓ mover</Text>
          <Text variant="small" color="textTertiary">↵ abrir</Text>
          {chosenHit?.kind === 'task' && <Text variant="small" color="textTertiary">⌘↵ {chosenHit.task.is_completed ? 'reabrir' : 'concluir'}</Text>}
          {words.length > 0 && <Text variant="small" color="textTertiary">Tab filtra</Text>}
          <View style={{ flex: 1 }} />
          <Text variant="small" color="textTertiary">esc fechar</Text>
        </View>
      )}
    </Sheet>
  );
}

function recentHit(data: Data, r: Recent): Hit | null {
  if (r.kind === 'task') {
    const task = data.tasks.find((t) => t.id === r.id && !t.deleted_at);
    return task ? { kind: 'task', task, score: 0 } : null;
  }
  if (r.kind === 'folder') {
    const folder = data.folders.find((f) => f.id === r.id && !f.deleted_at);
    return folder ? { kind: 'folder', folder, score: 0 } : null;
  }
  const note = data.notes.find((n) => n.id === r.id && !n.deleted_at);
  return note ? { kind: 'note', note, score: 0 } : null;
}

const rowKey = (row: Row) =>
  row.type === 'hit' ? hitKey(row.hit) : row.type === 'more' ? `more:${row.kind}` : row.type === 'go' ? `go:${row.href}` : row.type === 'new' ? `new:${row.make}` : 'create';

/** Onde está uma tarefa: projeto · área, ou a lista. */
export function taskPlace(data: Data, t: Task) {
  const folder = data.folders.find((f) => f.id === t.folder_id);
  if (folder) {
    const area = areaOf(folder.id, data.folders);
    return area && area.id !== folder.id ? `${folder.name} · ${area.name}` : folder.name;
  }
  const list = (['today', 'upcoming', 'inbox', 'logbook'] as SystemList[]).find((l) => inList(t, l));
  return listName[list ?? 'inbox'];
}

function folderKind(data: Data, f: Folder) {
  if (f.category === ParaCategory.Areas) return 'Área';
  const area = data.folders.find((a) => a.id === f.parent_area_id);
  return area ? `Projeto em ${area.name}` : 'Projeto';
}

function RowView({ row, words, selected, compact, onHover, onPress }: { row: Row; words: string[]; selected: boolean; compact: boolean; onHover: () => void; onPress: () => void }) {
  const store = useStore();
  const c = useColors();
  const wide = useIsWide();
  const hover = Platform.OS === 'web' ? { onHoverIn: onHover } : null;

  if (row.type === 'more') {
    return (
      <Touchable selected={selected} onPress={onPress} {...hover} style={styles.row}>
        <View style={styles.icon} />
        <Text variant="meta" color="accentText">Ver mais {row.count}</Text>
      </Touchable>
    );
  }
  if (row.type === 'go' || row.type === 'new' || row.type === 'create') {
    const icon: IconName = row.type === 'create' ? 'add' : row.icon;
    const label = row.type === 'create' ? `Criar tarefa «${row.title}»` : row.label;
    return (
      <Touchable selected={selected} onPress={onPress} {...hover} style={styles.row}>
        <Icon name={icon} size={16} color={row.type === 'go' ? 'textTertiary' : 'accentText'} />
        <Text variant="row" numberOfLines={1} style={{ flex: 1 }}>{label}</Text>
        {row.type === 'create' && wide && <Text variant="small" color="textTertiary">↵ para criar</Text>}
      </Touchable>
    );
  }

  const h = row.hit;
  let icon: React.ReactNode;
  let title: string;
  let sub: string | null = null;
  let side: { text: string; warn?: boolean } | null = null;
  if (h.kind === 'task') {
    icon = <Icon name={h.task.is_completed ? 'checkmark-circle' : 'ellipse-outline'} size={16} color="textTertiary" />;
    title = h.task.title || 'Nova tarefa';
    sub = taskPlace(store, h.task);
    if (h.task.when_date && !h.task.is_completed) {
      const label = formatDue(h.task.when_date, h.task.has_when_time);
      side = { text: label, warn: new Date(h.task.when_date) < new Date(new Date().toDateString()) };
    }
  } else if (h.kind === 'folder') {
    icon = <FolderGlyph folder={h.folder} size={16} color={h.folder.category === ParaCategory.Areas ? h.folder.color_hex || c.textTertiary : c.textTertiary} fallback={<Icon name={folderIcon(h.folder)} size={16} color="textTertiary" />} />;
    title = h.folder.name || 'Sem nome';
    sub = folderKind(store, h.folder) + (h.folder.completed_at ? ' · concluído' : '');
  } else {
    icon = <Icon name="document-text-outline" size={16} color="textTertiary" />;
    title = noteTitle(h.note);
    sub = `Nota · ${relativeAge(h.note.updated_at)}`;
  }
  const where = h.where && !compact ? `${h.where.label}: «${excerpt(h.where.text, words)}»` : null;

  return (
    <Touchable selected={selected} onPress={onPress} {...hover} style={[styles.row, !compact && styles.rowTall]}>
      <View style={styles.icon}>{icon}</View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Marked text={title} words={words} variant="rowStrong" numberOfLines={1} color={h.kind === 'task' && h.task.is_completed ? 'textTertiary' : 'text'} />
        {!compact && (where ? <Marked text={where} words={words} variant="meta" color="textTertiary" numberOfLines={1} /> : <Text variant="meta" color="textTertiary" numberOfLines={1}>{sub}</Text>)}
      </View>
      {side && !compact && <Text variant="meta" style={{ color: side.warn ? c.danger : c.textTertiary }}>{side.text}</Text>}
    </Touchable>
  );
}

/** À direita, o que está escolhido: o bastante para saber se é isto sem o abrir. */
function Preview({ hit, words }: { hit: Hit; words: string[] }) {
  const store = useStore();
  const c = useColors();
  const chip = (text: string, warn?: boolean) => (
    <View key={text} style={[styles.pchip, { backgroundColor: c.chip }]}>
      <Text variant="meta" style={{ color: warn ? c.warning : c.textSecondary }}>{text}</Text>
    </View>
  );

  if (hit.kind === 'task') {
    const t = hit.task;
    const steps = store.checklist_items.filter((i) => i.task_id === t.id);
    const chips = [
      t.is_completed ? chip('Concluída') : null,
      t.when_date ? chip(formatDue(t.when_date, t.has_when_time), true) : null,
      t.recurrence ? chip('Repete') : null,
      steps.length ? chip(`${steps.filter((s) => s.is_done).length} de ${steps.length} passos`) : null,
    ].filter(Boolean);
    return (
      <ScrollView contentContainerStyle={styles.pbody}>
        <Text variant="meta" color="textTertiary">{taskPlace(store, t)}</Text>
        <Marked text={t.title || 'Nova tarefa'} words={words} variant="title" />
        {chips.length > 0 && <View style={styles.pchips}>{chips}</View>}
        {t.notes ? <Marked text={t.notes.slice(0, 600)} words={words} variant="body" color="textSecondary" /> : null}
        {steps.slice(0, 6).map((s) => (
          <View key={s.id} style={styles.pstep}>
            <Icon name={s.is_done ? 'checkmark-circle' : 'ellipse-outline'} size={14} color="textTertiary" />
            <Marked text={s.title} words={words} variant="row" color={s.is_done ? 'textTertiary' : 'textSecondary'} numberOfLines={1} style={{ flex: 1 }} />
          </View>
        ))}
      </ScrollView>
    );
  }

  if (hit.kind === 'folder') {
    const f = hit.folder;
    const ids = new Set([f.id, ...store.folders.filter((p) => p.parent_area_id === f.id).map((p) => p.id)]);
    const open = store.tasks.filter((t) => !t.deleted_at && !t.is_completed && t.folder_id && ids.has(t.folder_id));
    return (
      <ScrollView contentContainerStyle={styles.pbody}>
        <Text variant="meta" color="textTertiary">{folderKind(store, f)}</Text>
        <Marked text={f.name || 'Sem nome'} words={words} variant="title" />
        <View style={styles.pchips}>{chip(open.length ? `${open.length} por fazer` : 'Nada por fazer')}</View>
        {f.notes ? <Marked text={f.notes.slice(0, 400)} words={words} variant="body" color="textSecondary" /> : null}
        {open.slice(0, 6).map((t) => (
          <View key={t.id} style={styles.pstep}>
            <Icon name="ellipse-outline" size={14} color="textTertiary" />
            <Text variant="row" color="textSecondary" numberOfLines={1} style={{ flex: 1 }}>{t.title || 'Nova tarefa'}</Text>
          </View>
        ))}
      </ScrollView>
    );
  }

  const n = hit.note;
  const body = plain(n.body);
  return (
    <ScrollView contentContainerStyle={styles.pbody}>
      <Text variant="meta" color="textTertiary">Nota · editada {relativeAge(n.updated_at)}</Text>
      <Marked text={noteTitle(n)} words={words} variant="title" />
      {body ? <Marked text={hit.where ? excerpt(body, words, 160) : body.slice(0, 600)} words={words} variant="body" color="textSecondary" /> : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: space[3], paddingHorizontal: space[5], paddingBottom: space[3] },
  filters: { flexDirection: 'row', alignItems: 'center', gap: space[3], paddingHorizontal: space[5], paddingBottom: space[3] },
  chips: { gap: 6 },
  chip: { height: 26, paddingHorizontal: 10, borderRadius: 13, borderWidth: 1, justifyContent: 'center' },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 4 },
  rule: { height: StyleSheet.hairlineWidth },
  body: { flexDirection: 'row' },
  groupTitle: { paddingHorizontal: space[3], paddingTop: space[3], paddingBottom: space[1] },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[3], minHeight: 36, paddingHorizontal: space[3] },
  rowTall: { minHeight: 46, paddingVertical: 5 },
  icon: { width: 16, alignItems: 'center' },
  preview: { width: 400, borderLeftWidth: StyleSheet.hairlineWidth },
  pbody: { padding: space[5], gap: space[3] },
  pchips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  pchip: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.xs },
  pstep: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  foot: { flexDirection: 'row', alignItems: 'center', gap: space[4], paddingHorizontal: space[5], paddingVertical: space[2], borderTopWidth: StyleSheet.hairlineWidth },
});
