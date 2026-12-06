import { memo, useEffect, useLayoutEffect, useRef, useState, type ComponentRef } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View, type GestureResponderEvent, type TextInput } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withSpring, withTiming, ZoomIn } from 'react-native-reanimated';

import { folderIcon } from '@/lib/folders';
import { formatDue, startOfDay } from '@/lib/dates';
import { isToday, when } from '@/lib/lists';
import { haptic } from '@/lib/haptics';
import { parseQuickAdd } from '@/lib/quickAdd';
import { webData } from '@/lib/web';
import { byOrder, live, useStore } from '@/lib/store';
import { ParaCategory, recurrenceName, type ChecklistItem, type Priority, type Recurrence, type Task } from '@/lib/types';
import { useTrash } from '@/lib/useTrash';
import { spring, timing } from '@/theme/motion';
import { font, layout, radius, space, tabular } from '@/theme/tokens';
import { useColors, useDense } from '@/theme/theme';
import { Anchored, Field, Icon, IconButton, Menu, MenuItem, Sheet, Text, ToolChip, ToolIconButton, Touchable, useIsWide, type IconName } from '@/ui';

import { WhenButton, WhenPicker, whenText } from './WhenPicker';
import { useFrame } from './editing';

/**
 * O visto: um quadrado de cantos suaves, como na direção do Juice. Feito,
 * pinta-se de verde. Ao marcar, encolhe e volta com uma mola curta, e o visto
 * aparece a crescer. A prioridade já não pinta o contorno: vai numa etiqueta
 * à direita da linha.
 */
export function Checkbox({ checked, onPress, size, label }: { checked: boolean; onPress: () => void; size?: number; label?: string }) {
  const c = useColors();
  const dense = useDense();
  const side = size ?? (dense ? 15 : 18);
  const scale = useSharedValue(1);
  // O visto só cresce quando é tocado aqui: ao abrir uma lista de tarefas feitas
  // (o Registo) os vistos já lá estão, não aparecem um a um.
  const [touched, setTouched] = useState(false);
  const bounce = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  return (
    <Pressable
      onPress={() => {
        if (!checked) {
          scale.set(withSequence(withTiming(0.78, timing.fast), withSpring(1, spring.snappy)));
          haptic('tap');
        }
        setTouched(true);
        onPress();
      }}
      hitSlop={12}
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked }}>
      <Animated.View
        style={[
          styles.check,
          { width: side, height: side, borderRadius: Math.round((side * 4) / 15), borderColor: checked ? c.doneText : c.control, backgroundColor: checked ? c.doneFill : 'transparent' },
          bounce,
        ]}>
        {checked && (
          <Animated.View entering={touched ? ZoomIn.springify().damping(spring.snappy.damping).stiffness(spring.snappy.stiffness).mass(spring.snappy.mass) : undefined}>
            <Icon name="checkmark" size={Math.round(side * 0.7)} color="doneCheck" />
          </Animated.View>
        )}
      </Animated.View>
    </Pressable>
  );
}

/** P1, P2, P3: uma etiqueta pequena num dos três azuis. */
export function PriorityBadge({ priority }: { priority: Priority }) {
  const c = useColors();
  if (priority >= 4) return null;
  const tone = (['p1', 'p2', 'p3'] as const)[priority - 1];
  return (
    <View style={[styles.tag, { backgroundColor: c[`${tone}Soft`] }]} accessibilityLabel={`Prioridade ${priority}`}>
      <Text variant="badge" color={tone} style={tabular}>P{priority}</Text>
    </View>
  );
}

/**
 * Onde a linha está a ser mostrada. Diz o que é redundante e não vale a pena
 * repetir: em "Hoje" não se escreve "Hoje", num projeto não se escreve o nome
 * do projeto.
 */
export type RowContext = 'inbox' | 'today' | 'upcoming' | 'logbook' | 'folder' | 'note';

/** O que uma linha faz quando se lhe toca. Um só objeto, estável, partilhado pelas linhas de uma secção. */
export type RowHandlers = {
  press: (task: Task, e: GestureResponderEvent) => void;
  toggle: (task: Task) => void;
  action: (task: Task, name: string) => void;
};

/**
 * Uma tarefa numa lista. Sem bordas nem caixas: o visto, o título, e à
 * direita só o que ajuda a decidir.
 *
 * Não lê a store nem o contexto do ecrã: recebe já calculado o que mostra,
 * para que uma mudança numa tarefa só volte a desenhar essa linha — uma lista
 * de 500 tarefas não se pode redesenhar inteira a cada visto.
 */
export const TaskRow = memo(function TaskRow({
  task,
  context,
  wide,
  selected,
  editing,
  folderName,
  areaColor,
  stepsDone,
  stepsTotal,
  handlers,
}: {
  task: Task;
  context: RowContext;
  wide: boolean;
  selected: boolean;
  editing: boolean;
  /** O projeto ou área da tarefa, quando não é a própria lista. */
  folderName?: string;
  /** A cor da área da tarefa (em "Em breve"): um ponto antes do nome da pasta. */
  areaColor?: string;
  stepsDone: number;
  stepsTotal: number;
  handlers: RowHandlers;
}) {
  const today = isToday(task);
  // Em "Qualquer altura" e nas pastas, uma estrela diz "isto é para hoje".
  const showStar = today && (context === 'folder' || context === 'note');
  const showWhen = !!task.when_date && !today && !task.is_completed && context !== 'upcoming' && context !== 'logbook';
  const folder = wide ? folderName : undefined;
  const rowLine = useColors().rowLine;

  // Nos ecrãs largos a tarefa abre no sítio, como um cartão no meio da lista.
  if (wide && editing) return <TaskCard task={task} />;

  // O que se vê, dito por extenso para o leitor de ecrã; os gestos de deslizar
  // passam a ações que se escolhem com o rotor.
  const spoken = [
    task.title || 'Nova tarefa',
    task.is_completed ? 'concluída' : null,
    today && !task.is_completed ? (task.when_bucket === 'evening' ? 'esta noite' : 'hoje') : null,
    showWhen ? formatDue(task.when_date!, task.has_when_time) : null,
    folderName ?? null,
    stepsTotal ? `${stepsDone} de ${stepsTotal} passos` : null,
    task.notes ? 'com notas' : null,
    task.recurrence ? 'repete' : null,
  ].filter(Boolean).join(', ');

  // O fio fica por fora; por dentro, o fundo do hover e da seleção é arredondado
  // e não toca no fio.
  return (
    <View style={[styles.frame, { borderBottomColor: rowLine }]}>
      <Touchable
        onPress={(e) => handlers.press(task, e)}
        selected={selected}
        rounded={radius.button}
        style={[styles.item, wide && styles.itemWide]}
        accessibilityRole="button"
        accessibilityLabel={spoken}
        accessibilityHint="Abre a tarefa"
        accessibilityState={{ selected }}
        accessibilityActions={[
          { name: 'complete', label: task.is_completed ? 'Reabrir' : 'Concluir' },
          { name: 'when', label: 'Quando…' },
          { name: 'move', label: 'Mover…' },
          { name: 'trash', label: 'Apagar' },
        ]}
        onAccessibilityAction={(e) => handlers.action(task, e.nativeEvent.actionName)}>
        <Checkbox checked={task.is_completed} onPress={() => handlers.toggle(task)} label={task.title || 'Nova tarefa'} />
        <View style={styles.rowBody}>
          {showStar && <Icon name={task.when_bucket === 'evening' ? 'moon-outline' : 'star-outline'} size={13} color="textTertiary" />}
          <Text
            variant="row"
            color={task.is_completed ? 'doneText' : 'text'}
            style={[styles.title, task.is_completed && { textDecorationLine: 'line-through' }]}
            numberOfLines={1}>
            {task.title || 'Nova tarefa'}
          </Text>
          <View style={styles.rowMeta}>
            {task.notes ? <Icon name="document-text-outline" size={13} color="textTertiary" /> : null}
            {stepsTotal > 0 && (
              <Text variant="meta" color="textTertiary" style={tabular}>{stepsDone}/{stepsTotal}</Text>
            )}
            {task.recurrence && <Icon name="repeat-outline" size={13} color="textTertiary" />}
            {areaColor ? <View style={[styles.areaDot, { backgroundColor: areaColor }]} /> : null}
            {folder ? <Text variant="meta" color="textTertiary" numberOfLines={1} style={{ flexShrink: 1, marginLeft: areaColor ? -3 : 0 }}>{folder}</Text> : null}
            {showWhen && (
              <Text variant="meta" color="textTertiary" numberOfLines={1} style={[tabular, { flexShrink: 0 }]}>{formatDue(task.when_date!, task.has_when_time)}</Text>
            )}
            {task.has_when_time && today && task.when_date && (
              <Text variant="meta" color="textTertiary" style={[tabular, { flexShrink: 0 }]}>{formatDue(task.when_date, true).split(', ')[1]}</Text>
            )}
            {!task.is_completed && <PriorityBadge priority={task.priority} />}
          </View>
        </View>
      </Touchable>
    </View>
  );
});

/**
 * "Nova tarefa", escrita em linguagem natural. Os `defaults` dizem onde ela
 * cai (a pasta, a secção, hoje); o que se escrever ("amanhã", "#casa") ganha.
 */
export function QuickAdd({ defaults = {}, placeholder }: { defaults?: Partial<Task>; placeholder?: string }) {
  const c = useColors();
  const dense = useDense();
  const { addTask, folders } = useStore();
  const [text, setText] = useState('');
  const [focused, setFocused] = useState(false);
  const parsed = text.trim() ? parseQuickAdd(text, live(folders).filter((f) => !f.completed_at)) : null;
  const hints = parsed
    ? [
        parsed.when_bucket === 'evening' ? 'Esta noite' : parsed.when_date && formatDue(parsed.when_date, parsed.has_when_time),
        parsed.folder_id && folders.find((f) => f.id === parsed.folder_id)?.name,
        parsed.priority < 4 && `P${parsed.priority}`,
        parsed.recurrence && recurrenceName(parsed.recurrence),
      ].filter(Boolean)
    : [];

  const submit = () => {
    if (!parsed || !parsed.title) return;
    const decided = parsed.when_date || parsed.when_bucket;
    addTask({
      ...defaults,
      title: parsed.title,
      priority: parsed.priority < 4 ? parsed.priority : (defaults.priority ?? 4),
      recurrence: parsed.recurrence ?? defaults.recurrence ?? null,
      ...(decided ? { when_date: parsed.when_date, when_bucket: parsed.when_bucket, has_when_time: parsed.has_when_time } : {}),
      ...(parsed.folder_id ? { folder_id: parsed.folder_id, heading_id: null } : {}),
    });
    setText('');
  };

  return (
    <View style={[styles.row, { borderBottomColor: focused ? c.accentText : c.rowLine }]} {...webData({ quickadd: '1' })}>
      <View style={[styles.addRing, { width: dense ? 15 : 18, height: dense ? 15 : 18, borderRadius: dense ? 4 : 5, borderColor: focused ? c.accent : c.control }]}>
        <Icon name="add" size={13} color={focused ? 'accentText' : 'textTertiary'} />
      </View>
      <Field
        bare
        value={text}
        onChangeText={setText}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onSubmitEditing={submit}
        submitBehavior="submit"
        returnKeyType="done"
        placeholder={placeholder ?? 'Nova tarefa'}
        style={{ flex: 1, minHeight: 24 }}
      />
      {hints.length > 0 && (
        <View style={styles.hints}>
          {hints.map((h) => (
            <View key={String(h)} style={[styles.hint, { backgroundColor: c.accentSoft }]}>
              <Text variant="meta" color="accentText">{h}</Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

const repeatOptions = (base: Date): (Recurrence | null)[] => [
  null,
  { kind: 'daily' },
  { kind: 'weekdays' },
  { kind: 'weekly', weekday: base.getDay() + 1 },
  { kind: 'monthly', day: base.getDate() },
];

/** Fechar o editor; uma tarefa acabada de criar pelo + e deixada vazia não fica. */
function useCloseEditor() {
  const { editing, close } = useFrame();
  const store = useStore();
  return () => {
    const task = store.tasks.find((t) => t.id === editing?.id);
    if (editing?.discardIfEmpty && task && !task.title.trim() && !task.notes.trim()) store.purge('tasks', task.id);
    close();
  };
}

/**
 * O editor no telemóvel: uma folha que sobe do fundo. Nos ecrãs largos a
 * tarefa abre no sítio (`TaskCard`) e esta folha não aparece.
 */
export function TaskEditor() {
  const store = useStore();
  const wide = useIsWide();
  const { editing } = useFrame();
  const trash = useTrash();
  const close = useCloseEditor();
  const task = store.tasks.find((t) => t.id === editing?.id);
  const [last, setLast] = useState<Task | undefined>(task);
  if (task && task !== last) setLast(task);
  const shown = task ?? last;

  return (
    <Sheet open={!wide && !!task && !task.deleted_at} onClose={close}>
      {shown && <EditorBody task={shown} onClose={close} onTrash={() => { trash('tasks', shown.id); close(); }} />}
    </Sheet>
  );
}

/**
 * A tarefa abre a descer 4 px e a crescer quase nada, em 180 ms. Feito à mão:
 * um `Keyframe` do Reanimated na web deixa o cartão em `position: absolute`, e
 * a lista mede a linha com 0 de altura.
 */
function useCardOpen() {
  const reduced = useReducedMotion();
  const shown = useSharedValue(reduced ? 1 : 0);
  useEffect(() => {
    if (!reduced) shown.set(withTiming(1, { duration: 180, easing: Easing.bezier(0.22, 1, 0.36, 1) }));
  }, [reduced, shown]);
  return useAnimatedStyle(() => {
    const t = shown.get();
    return { opacity: t, transform: [{ translateY: (1 - t) * -4 }, { scale: 0.995 + 0.005 * t }] };
  });
}

/**
 * Na web um campo de várias linhas nasce com duas e não muda de altura. Este
 * começa com uma e acompanha o texto, a crescer e a encolher; no telemóvel o
 * campo já o faz sozinho.
 */
const oneRow = Platform.OS === 'web' ? ({ rows: 1 } as object) : {};
function useGrow(value: string) {
  const ref = useRef<ComponentRef<typeof TextInput>>(null);
  useLayoutEffect(() => {
    if (Platform.OS !== 'web') return;
    const el = ref.current as unknown as HTMLTextAreaElement | null;
    if (!el) return;
    const fit = () => {
      el.style.height = 'auto';
      el.style.height = `${el.scrollHeight}px`;
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [value]);
  return ref;
}

/** A sombra do cartão (na web, com um anel de 1 px por fora do contorno). */
const cardShadow = (dark: boolean) =>
  Platform.OS === 'web'
    ? ({ boxShadow: dark ? '0 12px 32px rgba(0, 0, 0, 0.34), 0 0 0 1px rgba(255, 255, 255, 0.04)' : '0 12px 32px rgba(15, 23, 42, 0.10), 0 0 0 1px rgba(15, 23, 42, 0.03)' } as object)
    : { shadowColor: '#000000', shadowOpacity: dark ? 0.34 : 0.1, shadowRadius: 32, shadowOffset: { width: 0, height: 12 }, elevation: 8 };

/**
 * A tarefa aberta no sítio: a linha cresce para um cartão elevado e as
 * vizinhas afastam-se. Fecha com Esc ou com um clique fora dele.
 */
function TaskCard({ task }: { task: Task }) {
  const c = useColors();
  const trash = useTrash();
  const close = useCloseEditor();
  const open = useCardOpen();
  // Na web, o nó de uma View é o próprio elemento do DOM.
  const ref = useRef<HTMLElement | null>(null);
  const closeRef = useRef(close);
  useEffect(() => {
    closeRef.current = close;
  });

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    // Um popover aberto (quando, repetir, pasta) é um diálogo à parte: um clique
    // ou um Esc lá dentro é dele, não do cartão.
    const inDialog = (target: EventTarget | null) => target instanceof Element && !!target.closest('[aria-modal="true"]');
    const dialogOpen = () => !!document.querySelector('[aria-modal="true"]');
    const onDown = (e: MouseEvent) => {
      const node = ref.current;
      if (!node || node.contains(e.target as Node) || inDialog(e.target)) return;
      // Um clique a sério cai sempre em alguma coisa da app. Um mousedown na
      // raiz da página, fora da área visível (-1, -1), vem do sistema e não
      // é um clique fora do cartão.
      if (e.target === document.documentElement || e.clientX < 0 || e.clientY < 0) return;
      closeRef.current();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !dialogOpen()) closeRef.current();
    };
    document.addEventListener('mousedown', onDown);
    // Na fase de captura: um campo de texto do react-native-web não deixa as
    // teclas subir, e o Esc tem de fechar mesmo com o cursor no título.
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey, true);
    };
  }, []);

  return (
    <Animated.View
      ref={(n: unknown) => {
        ref.current = n as unknown as HTMLElement | null;
      }}
      style={[styles.card, { backgroundColor: c.surface, borderColor: c.raisedBorder }, cardShadow(c.dark), open]}>
      <EditorBody inline task={task} onClose={close} onTrash={() => { trash('tasks', task.id); close(); }} />
    </Animated.View>
  );
}

/** A prioridade, no "…" da tarefa aberta: P1, P2, P3 com a etiqueta ao lado. */
function PriorityMenu({ value, onPick }: { value: Priority; onPick: (p: Priority) => void }) {
  const c = useColors();
  return (
    <View style={styles.priorityMenu} accessibilityRole="menu" accessibilityLabel="Prioridade">
      <Text variant="badge" color="textQuaternary" style={styles.priorityLabel}>Prioridade</Text>
      {([1, 2, 3, 4] as Priority[]).map((p) => {
        const on = value === p;
        return (
          <Touchable
            key={p}
            rounded={radius.xs}
            onPress={() => onPick(p)}
            style={[styles.priorityItem, on && { backgroundColor: c.chipOn }]}
            accessibilityRole="menuitem"
            accessibilityState={{ checked: on }}>
            <Text variant="row" color={on ? 'chipOnText' : 'text'} style={styles.priorityText}>{p === 4 ? 'Sem prioridade' : `P${p}`}</Text>
            {p < 4 && <PriorityBadge priority={p} />}
          </Touchable>
        );
      })}
    </View>
  );
}

/**
 * Um passo da tarefa aberta. O x para o tirar só aparece com o rato por cima
 * (ou com o foco); no telemóvel, onde não há rato, está sempre lá.
 */
function StepRow({ item, inline }: { item: ChecklistItem; inline?: boolean }) {
  const c = useColors();
  const store = useStore();
  const [hover, setHover] = useState(false);
  const [focus, setFocus] = useState(false);
  return (
    <View
      onPointerEnter={() => setHover(true)}
      onPointerLeave={() => setHover(false)}
      style={[styles.step, smoothBg, { backgroundColor: hover ? c.hoverSoft : 'transparent' }]}>
      <Checkbox size={13} checked={item.is_done} label={item.title} onPress={() => store.updateChecklistItem(item.id, { is_done: !item.is_done })} />
      <Field
        bare
        value={item.title}
        onChangeText={(title) => store.updateChecklistItem(item.id, { title })}
        style={[{ flex: 1 }, inline && styles.stepText, item.is_done && { color: c.textQuaternary, textDecorationLine: 'line-through' }]}
      />
      <Pressable
        onPress={() => store.deleteChecklistItem(item.id)}
        onFocus={() => setFocus(true)}
        onBlur={() => setFocus(false)}
        accessibilityRole="button"
        accessibilityLabel="Tirar passo"
        hitSlop={4}
        style={(state) => {
          const { hovered, pressed } = state as { pressed: boolean; hovered?: boolean };
          return [styles.stepRemove, smoothBg, { opacity: !inline || hover || focus ? 1 : 0, backgroundColor: hovered || pressed ? c.pressed : 'transparent' }];
        }}>
        {(state) => <Icon name="close" size={12} color={(state as { hovered?: boolean }).hovered ? 'text' : 'textQuaternary'} />}
      </Pressable>
    </View>
  );
}

const smoothBg = Platform.OS === 'web' ? ({ transitionProperty: 'background-color, opacity', transitionDuration: '120ms' } as object) : null;

/** Um botão só com ícone na barra do cartão do calendário; acende a azul quando a tarefa tem aquilo. */
function BarIcon({ icon, label, active, onPress }: { icon: IconName; label: string; active?: boolean; onPress: (e: GestureResponderEvent) => void }) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: !!active }}
      {...(Platform.OS === 'web' ? ({ title: label } as object) : {})}
      style={(state) => {
        const { hovered, pressed } = state as { hovered?: boolean; pressed: boolean };
        return [styles.barIcon, smoothBg, { backgroundColor: active ? c.chipOn : hovered || pressed ? c.chip : 'transparent' }];
      }}>
      {(state) => {
        const hot = (state as { hovered?: boolean }).hovered || state.pressed;
        return <Icon name={icon} size={15} color={active ? 'chipOnText' : hot ? 'text' : 'textSecondary'} />;
      }}
    </Pressable>
  );
}

/**
 * A tarefa aberta. `inline` é o cartão na lista; `pop` é o do calendário: o
 * título e o quando, e uma barra de ícones no fundo. As notas e os passos só
 * aparecem quando se pedem (ou quando já os há), para não parecerem obrigatórios.
 */
export function EditorBody({ task, onClose, onTrash, inline, pop }: { task: Task; onClose: () => void; onTrash: () => void; inline?: boolean; pop?: boolean }) {
  const c = useColors();
  const store = useStore();
  const { linger } = useFrame();
  const [step, setStep] = useState('');
  const titleRef = useGrow(task.title);
  const notesRef = useGrow(task.notes);
  const stepRef = useRef<ComponentRef<typeof TextInput>>(null);
  const [showNotes, setShowNotes] = useState(false);
  const [showSteps, setShowSteps] = useState(false);
  const focusNext = useRef<'notes' | 'steps' | null>(null);
  useEffect(() => {
    const f = focusNext.current;
    focusNext.current = null;
    if (f === 'notes') notesRef.current?.focus();
    if (f === 'steps') stepRef.current?.focus();
  }, [showNotes, showSteps, notesRef]);

  const update = (patch: Partial<Task>) => store.updateTask(task.id, patch);
  const whenDate = task.when_date ? new Date(task.when_date) : null;
  const today = startOfDay(new Date());
  const folders = live(store.folders).filter((f) => f.category !== ParaCategory.Archive && (!f.completed_at || f.id === task.folder_id)).sort(byOrder);
  const folder = folders.find((f) => f.id === task.folder_id);
  const headings = folder ? store.headings.filter((h) => h.folder_id === folder.id).sort((a, b) => a.sort_order - b.sort_order) : [];
  const heading = headings.find((h) => h.id === task.heading_id);
  const steps = store.checklist_items.filter((s) => s.task_id === task.id).sort((a, b) => a.sort_order - b.sort_order);
  // O visto da tarefa e o espaço até ao título: as notas e os passos alinham com o título.
  const check = inline ? 16 : 18;
  const indent = check + 11;
  const done = task.is_completed && { color: c.doneText, textDecorationLine: 'line-through' as const };

  const repeatMenu = (close: () => void) => (
              <Menu>
                {repeatOptions(whenDate ?? today).map((r) => (
                  <MenuItem
                    key={r ? r.kind : 'none'}
                    label={r ? recurrenceName(r) : 'Não repete'}
                    checked={r ? task.recurrence?.kind === r.kind : !task.recurrence}
                    onPress={() => {
                      update({ recurrence: r, ...(r && !task.when_date ? when.today() : {}) });
                      close();
                    }}
                  />
                ))}
              </Menu>
            );
  const folderMenu = (close: () => void) => (
              <ScrollView style={{ maxHeight: 360 }}>
                <Menu>
                  <MenuItem icon="file-tray-outline" label="Entrada (sem pasta)" checked={!task.folder_id} onPress={() => { update({ folder_id: null, heading_id: null }); close(); }} />
                  {folders.map((f) => (
                    <View key={f.id}>
                      <MenuItem icon={folderIcon(f)} label={f.name || 'Sem nome'} checked={task.folder_id === f.id && !task.heading_id} onPress={() => { update({ folder_id: f.id, heading_id: null }); close(); }} />
                      {store.headings
                        .filter((h) => h.folder_id === f.id)
                        .sort((a, b) => a.sort_order - b.sort_order)
                        .map((h) => (
                          <View key={h.id} style={{ paddingLeft: 20 }}>
                            <MenuItem label={h.title || 'Secção'} checked={task.heading_id === h.id} onPress={() => { update({ folder_id: f.id, heading_id: h.id }); close(); }} />
                          </View>
                        ))}
                    </View>
                  ))}
                </Menu>
              </ScrollView>
            );
  const folderLabel = folder ? (heading ? `${folder.name} › ${heading.title || 'Secção'}` : folder.name) : 'Sem pasta';

  const body = (
    <>
      <View style={styles.editorHead}>
        <View style={{ paddingTop: inline ? 4 : 3 }}>
          <Checkbox
            size={check}
            checked={task.is_completed}
            label={task.title || 'Nova tarefa'}
            onPress={() => {
              if (!task.is_completed) linger(task.id);
              store.toggleTask(task);
            }}
          />
        </View>
        <Field
          bare
          variant={inline ? 'row' : 'headline'}
          value={task.title}
          onChangeText={(title) => update({ title })}
          placeholder="Nome da tarefa"
          multiline
          {...oneRow}
          ref={titleRef}
          style={[{ flex: 1 }, inline && styles.cardTitle, done]}
          autoFocus={!task.title || inline}
        />
        {!inline && <IconButton icon="close" label="Fechar" onPress={onClose} />}
      </View>

      <View style={[styles.editorBody, { paddingLeft: indent }]}>
        <Field
          bare
          value={task.notes}
          onChangeText={(notes) => update({ notes })}
          placeholder="Notas"
          multiline
          {...oneRow}
          ref={notesRef}
          style={[styles.notes, inline && styles.notesWide, { color: c.textSecondary }]}
        />

        <View style={styles.steps}>
          {steps.map((s) => (
            <StepRow key={s.id} item={s} inline={inline} />
          ))}
          <View style={styles.stepAdd}>
            <View style={styles.stepIcon}>
              <Icon name="add" size={13} color="textQuaternary" />
            </View>
            <Field
              bare
              value={step}
              onChangeText={setStep}
              placeholder="Passo"
              submitBehavior="submit"
              onSubmitEditing={() => {
                if (!step.trim()) return;
                store.addChecklistItem(task.id, step.trim());
                setStep('');
              }}
              style={[{ flex: 1 }, inline && styles.stepText]}
            />
          </View>
        </View>
      </View>

      <View style={[styles.editorFoot, { borderTopColor: c.border }]}>
        <View style={styles.chips}>
          <WhenButton task={task} onChange={update} />

          <Anchored width={240} trigger={(open) => <ToolChip icon="repeat-outline" label={task.recurrence ? recurrenceName(task.recurrence) : 'Repetir'} active={!!task.recurrence} onPress={open} />}>
            {repeatMenu}
          </Anchored>

          <Anchored width={260} trigger={(open) => <ToolChip folder icon="folder-outline" label={folderLabel} onPress={open} />}>
            {folderMenu}
          </Anchored>
        </View>

        <View style={styles.footActions}>
          <Anchored width={164} trigger={(open) => <ToolIconButton icon="ellipsis-horizontal" label="Mais opções" onPress={open} />}>
            {(close) => <PriorityMenu value={task.priority} onPick={(p) => { update({ priority: p }); close(); }} />}
          </Anchored>
          <ToolIconButton danger icon="trash-outline" label="Apagar tarefa" onPress={onTrash} />
        </View>
      </View>
    </>
  );

  if (pop) {
    const whenLabel = whenText(task);
    const whenIcon: IconName = task.when_bucket === 'evening' ? 'moon-outline' : task.has_when_time ? 'time-outline' : 'calendar-outline';
    const notesOpen = showNotes || !!task.notes;
    const stepsOpen = showSteps || steps.length > 0;
    const meta = [whenLabel, task.recurrence ? recurrenceName(task.recurrence) : null].filter(Boolean).join(' · ');
    return (
      <View>
        <View style={styles.popMain}>
          <View style={styles.editorHead}>
            <View style={{ paddingTop: 3 }}>
              <Checkbox
                size={check}
                checked={task.is_completed}
                label={task.title || 'Nova tarefa'}
                onPress={() => {
                  if (!task.is_completed) linger(task.id);
                  store.toggleTask(task);
                }}
              />
            </View>
            <Field
              bare
              value={task.title}
              onChangeText={(title) => update({ title })}
              placeholder="Nome da tarefa"
              multiline
              {...oneRow}
              ref={titleRef}
              style={[{ flex: 1 }, styles.popTitle, done]}
              autoFocus={!task.title}
            />
          </View>

          {(meta || notesOpen || stepsOpen) && (
            <View style={[styles.popBody, { paddingLeft: indent }]}>
              {meta ? (
                <Anchored width={300} trigger={(open) => (
                  <Pressable onPress={open} accessibilityRole="button" accessibilityLabel={`Quando: ${meta}`} style={styles.popWhen}>
                    <Icon name={whenIcon} size={12} color="chipOnText" />
                    <Text variant="meta" color="chipOnText" numberOfLines={1}>{meta}</Text>
                  </Pressable>
                )}>
                  {(close) => <WhenPicker value={task} onChange={update} onClose={close} />}
                </Anchored>
              ) : null}
              {notesOpen && (
                <Field
                  bare
                  value={task.notes}
                  onChangeText={(notes) => update({ notes })}
                  onBlur={() => !task.notes.trim() && setShowNotes(false)}
                  placeholder="Notas"
                  multiline
                  {...oneRow}
                  ref={notesRef}
                  style={[styles.notes, styles.notesWide, { color: c.textSecondary }]}
                />
              )}
              {stepsOpen && (
                <View style={styles.steps}>
                  {steps.map((s) => (
                    <StepRow key={s.id} item={s} inline />
                  ))}
                  <View style={styles.stepAdd}>
                    <View style={styles.stepIcon}>
                      <Icon name="add" size={13} color="textQuaternary" />
                    </View>
                    <Field
                      bare
                      ref={stepRef}
                      value={step}
                      onChangeText={setStep}
                      onBlur={() => !step.trim() && setShowSteps(false)}
                      placeholder="Passo"
                      submitBehavior="submit"
                      onSubmitEditing={() => {
                        if (!step.trim()) return;
                        store.addChecklistItem(task.id, step.trim());
                        setStep('');
                      }}
                      style={[{ flex: 1 }, styles.stepText]}
                    />
                  </View>
                </View>
              )}
            </View>
          )}
        </View>

        <View style={[styles.popBar, { backgroundColor: c.bar, borderTopColor: c.border }]}>
          <Anchored width={300} trigger={(open) => <BarIcon icon={whenIcon} label={whenLabel ? `Quando: ${whenLabel}` : 'Quando'} active={!!whenLabel} onPress={open} />}>
            {(close) => <WhenPicker value={task} onChange={update} onClose={close} />}
          </Anchored>
          <Anchored width={240} trigger={(open) => <BarIcon icon="repeat-outline" label={task.recurrence ? recurrenceName(task.recurrence) : 'Repetir'} active={!!task.recurrence} onPress={open} />}>
            {repeatMenu}
          </Anchored>
          <BarIcon
            icon="reader-outline"
            label="Notas"
            active={!!task.notes}
            onPress={() => {
              focusNext.current = 'notes';
              if (notesOpen) notesRef.current?.focus();
              else setShowNotes(true);
            }}
          />
          <BarIcon
            icon="checkbox-outline"
            label="Passos"
            active={steps.length > 0}
            onPress={() => {
              focusNext.current = 'steps';
              if (stepsOpen) stepRef.current?.focus();
              else setShowSteps(true);
            }}
          />
          <View style={[styles.barRule, { backgroundColor: c.border }]} />
          <Anchored width={260} trigger={(open) => <ToolChip icon="folder-outline" label={folderLabel} active={!!folder} onPress={open} />}>
            {folderMenu}
          </Anchored>
          <View style={{ flex: 1 }} />
          <Anchored width={164} trigger={(open) => <ToolIconButton icon="ellipsis-horizontal" label="Mais opções" onPress={open} />}>
            {(close) => <PriorityMenu value={task.priority} onPick={(p) => { update({ priority: p }); close(); }} />}
          </Anchored>
          <ToolIconButton danger icon="trash-outline" label="Apagar tarefa" onPress={onTrash} />
        </View>
      </View>
    );
  }
  if (inline) return <View style={styles.cardInner}>{body}</View>;
  return (
    <ScrollView contentContainerStyle={styles.editor} keyboardShouldPersistTaps="handled">
      {body}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  check: { borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  // A linha do Juice: 36 de altura nos ecrãs largos, com um fio por baixo.
  row: { flexDirection: 'row', alignItems: 'center', gap: space[3], minHeight: layout.rowHeight - 4, paddingHorizontal: space[1], paddingVertical: 6, borderBottomWidth: StyleSheet.hairlineWidth },
  rowWide: { minHeight: 36, gap: 10 },
  // Uma tarefa: o fio por baixo no `frame`, o fundo arredondado no `item`, que
  // sai um pouco para os lados para o visto ficar onde estava.
  frame: { paddingVertical: 2, borderBottomWidth: StyleSheet.hairlineWidth },
  item: { flexDirection: 'row', alignItems: 'center', gap: space[3], minHeight: layout.rowHeight - 8, paddingVertical: 4, paddingHorizontal: space[1] + 4, marginHorizontal: -4 },
  itemWide: { minHeight: 32, gap: 10 },
  tag: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: radius.xs, flexShrink: 0 },
  rowBody: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space[2] },
  // O título ganha sempre: a informação à direita encolhe primeiro, e nunca
  // passa de metade da linha.
  title: { flexGrow: 1, flexShrink: 1, flexBasis: 'auto', minWidth: 80 },
  areaDot: { width: 7, height: 7, borderRadius: 3.5 },
  rowMeta: { flexDirection: 'row', alignItems: 'center', gap: space[2], marginLeft: 'auto', flexShrink: 1, maxWidth: '55%', justifyContent: 'flex-end' },
  addRing: { width: 18, height: 18, borderRadius: 5, borderWidth: 1.5, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center' },
  hints: { flexDirection: 'row', gap: 4 },
  hint: { paddingHorizontal: 6, paddingVertical: 1, borderRadius: radius.sm },
  // A tarefa aberta: o cartão do Juice, com 16/18/14 por dentro e 12 entre o
  // cabeçalho, o corpo e a barra; no telemóvel, a mesma ordem numa folha.
  editor: { padding: space[5], gap: 12 },
  card: { marginVertical: 14, marginHorizontal: -4, borderRadius: radius.md, borderWidth: 1 },
  cardInner: { paddingTop: 16, paddingHorizontal: 18, paddingBottom: 14, gap: 12 },
  editorHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 11 },
  cardTitle: { ...font('400'), fontSize: 14.5, lineHeight: 19.5, letterSpacing: -0.1, paddingVertical: 2 },
  editorBody: { gap: 10 },
  // O cartão do calendário: o título e o que já há; por baixo, a barra.
  popMain: { paddingTop: 16, paddingHorizontal: 18, paddingBottom: 16, gap: 8 },
  popTitle: { ...font('500'), fontSize: 15.5, lineHeight: 21, letterSpacing: -0.2, paddingVertical: 1 },
  popBody: { gap: 10 },
  popWhen: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', minHeight: 20 },
  popBar: { flexDirection: 'row', alignItems: 'center', gap: 2, paddingHorizontal: 10, paddingVertical: 8, borderTopWidth: StyleSheet.hairlineWidth },
  barIcon: { width: 30, height: 30, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
  barRule: { width: 1, height: 16, marginHorizontal: 5 },
  notes: { minHeight: 22 },
  notesWide: { fontSize: 12.5, lineHeight: 18.75 },
  steps: { gap: 4 },
  step: { flexDirection: 'row', alignItems: 'center', gap: 9, minHeight: 26, paddingVertical: 2, paddingHorizontal: 4, marginHorizontal: -4, borderRadius: radius.xs },
  stepText: { fontSize: 12.5, lineHeight: 17 },
  stepRemove: { width: 20, height: 20, borderRadius: 4, alignItems: 'center', justifyContent: 'center' },
  stepAdd: { flexDirection: 'row', alignItems: 'center', gap: 9, minHeight: 26, paddingVertical: 2 },
  stepIcon: { width: 13, height: 13, alignItems: 'center', justifyContent: 'center' },
  editorFoot: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingTop: 11, borderTopWidth: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, flexShrink: 1 },
  footActions: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  priorityMenu: { padding: 5, gap: 2 },
  priorityLabel: { textTransform: 'uppercase', letterSpacing: 0.42, paddingTop: 4, paddingHorizontal: 8, paddingBottom: 3 },
  priorityItem: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: 28, paddingHorizontal: 8 },
  priorityText: { fontSize: 12 },
});

