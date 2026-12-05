import { memo, useEffect, useRef, useState, type ReactNode } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View, type GestureResponderEvent } from 'react-native';
import Animated, { FadeIn, useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming, ZoomIn } from 'react-native-reanimated';

import { folderIcon } from '@/lib/folders';
import { formatDue, sameDay, startOfDay } from '@/lib/dates';
import { deadlineLabel, isOverdue, isToday, when } from '@/lib/lists';
import { haptic } from '@/lib/haptics';
import { parseQuickAdd } from '@/lib/quickAdd';
import { webData } from '@/lib/web';
import { byOrder, live, useStore } from '@/lib/store';
import { ParaCategory, recurrenceName, type Priority, type Recurrence, type Task } from '@/lib/types';
import { useTrash } from '@/lib/useTrash';
import { spring, timing } from '@/theme/motion';
import { elevation, font, layout, radius, space, tabular } from '@/theme/tokens';
import { useColors, useDense } from '@/theme/theme';
import { Anchored, Field, Icon, IconButton, Menu, MenuItem, Pill, Separator, Sheet, Text, Touchable, useIsWide } from '@/ui';

import { DatePicker } from './DatePicker';
import { TimeField } from './TimeField';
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

/** Um prazo que passou ou que é hoje: a etiqueta vermelha do Juice. */
export function OverdueTag({ label }: { label: string }) {
  const c = useColors();
  return (
    <View style={[styles.tag, { backgroundColor: c.dangerSoft }]}>
      <Text variant="badge" color="danger" style={[tabular, font('500')]} numberOfLines={1}>{label}</Text>
    </View>
  );
}

/**
 * Onde a linha está a ser mostrada. Diz o que é redundante e não vale a pena
 * repetir: em "Hoje" não se escreve "Hoje", num projeto não se escreve o nome
 * do projeto.
 */
export type RowContext = 'inbox' | 'today' | 'upcoming' | 'anytime' | 'someday' | 'logbook' | 'folder' | 'note';

/**
 * Uma tarefa numa lista. Sem bordas nem caixas: o visto, o título, e à
 * direita só o que ajuda a decidir.
 */
const spokenDeadline = (label: string) => (/^prazo/i.test(label) ? label.toLowerCase() : `prazo ${label.toLowerCase()}`);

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
  stepsDone: number;
  stepsTotal: number;
  handlers: RowHandlers;
}) {
  const today = isToday(task);
  // Em "Qualquer altura" e nas pastas, uma estrela diz "isto é para hoje".
  const showStar = today && (context === 'anytime' || context === 'folder' || context === 'note');
  const showWhen = !!task.when_date && !today && !task.is_completed && context !== 'upcoming' && context !== 'logbook';
  const folder = wide ? folderName : undefined;
  const urgent = !!task.deadline && (isOverdue(task) || sameDay(new Date(task.deadline), new Date()));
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
    task.deadline && !task.is_completed ? spokenDeadline(deadlineLabel(task.deadline)) : null,
    folderName ?? null,
    stepsTotal ? `${stepsDone} de ${stepsTotal} passos` : null,
    task.notes ? 'com notas' : null,
    task.recurrence ? 'repete' : null,
  ].filter(Boolean).join(', ');

  return (
    <Touchable
      onPress={(e) => handlers.press(task, e)}
      selected={selected}
      rounded={0}
      style={[styles.row, wide && styles.rowWide, { borderBottomColor: rowLine }]}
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
          {folder ? <Text variant="meta" color="textTertiary" numberOfLines={1} style={{ flexShrink: 1 }}>{folder}</Text> : null}
          {showWhen && (
            <Text variant="meta" color="textTertiary" numberOfLines={1} style={[tabular, { flexShrink: 0 }]}>{formatDue(task.when_date!, task.has_when_time)}</Text>
          )}
          {task.has_when_time && today && task.when_date && (
            <Text variant="meta" color="textTertiary" style={[tabular, { flexShrink: 0 }]}>{formatDue(task.when_date, true).split(', ')[1]}</Text>
          )}
          {task.deadline && !task.is_completed && (urgent ? (
            <OverdueTag label={deadlineLabel(task.deadline)} />
          ) : (
            <View style={styles.deadline}>
              <Icon name="flag-outline" size={12} color="textTertiary" />
              <Text variant="meta" color="textTertiary" numberOfLines={1} style={tabular}>
                {deadlineLabel(task.deadline)}
              </Text>
            </View>
          ))}
          {!task.is_completed && <PriorityBadge priority={task.priority} />}
        </View>
      </View>
    </Touchable>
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
        parsed.when_bucket === 'someday' ? 'Algum dia' : parsed.when_bucket === 'evening' ? 'Esta noite' : parsed.when_date && formatDue(parsed.when_date, parsed.has_when_time),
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

/** Como se diz o "quando" de uma tarefa num botão. */
export function whenLabel(task: Task): string | null {
  if (task.when_bucket === 'someday') return 'Algum dia';
  if (!task.when_date) return null;
  if (task.when_bucket === 'evening' && isToday(task)) return 'Esta noite';
  return formatDue(task.when_date, task.has_when_time);
}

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
 * A tarefa aberta no sítio: a linha cresce para um cartão elevado e as
 * vizinhas afastam-se. Fecha com Esc ou com um clique fora dele.
 */
function TaskCard({ task }: { task: Task }) {
  const c = useColors();
  const trash = useTrash();
  const close = useCloseEditor();
  // Na web, o nó de uma View é o próprio elemento do DOM.
  const ref = useRef<HTMLElement | null>(null);
  const closeRef = useRef(close);
  useEffect(() => {
    closeRef.current = close;
  });

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    // Um popover aberto (quando, prazo, pasta) é um diálogo à parte: um clique
    // ou um Esc lá dentro é dele, não do cartão.
    const inDialog = (target: EventTarget | null) => target instanceof Element && !!target.closest('[aria-modal="true"]');
    const dialogOpen = () => !!document.querySelector('[aria-modal="true"]');
    const onDown = (e: MouseEvent) => {
      const node = ref.current;
      if (!node || node.contains(e.target as Node) || inDialog(e.target)) return;
      closeRef.current();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !dialogOpen()) closeRef.current();
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, []);

  return (
    <Animated.View
      ref={(n: unknown) => {
        ref.current = n as unknown as HTMLElement | null;
      }}
      entering={FadeIn.duration(timing.standard.duration)}
      style={[styles.card, { backgroundColor: c.raised, borderColor: c.border, ...elevation(2, c) }]}>
      <EditorBody inline task={task} onClose={close} onTrash={() => { trash('tasks', task.id); close(); }} />
    </Animated.View>
  );
}

/**
 * Quando, ao minuto, numa linha: o dia (que abre o "Quando") e a hora de
 * início e de fim, que dá a duração. Aparece no editor do calendário.
 */
function Schedule({ task, update, dateButton }: { task: Task; update: (patch: Partial<Task>) => void; dateButton: ReactNode }) {
  const d = new Date(task.when_date!);
  const at = (m: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), Math.floor(m / 60), m % 60).toISOString();
  const start = task.has_when_time ? d.getHours() * 60 + d.getMinutes() : null;
  const span = task.duration ?? 30;
  return (
    <View style={styles.schedule}>
      {dateButton}
      {start === null ? (
        <Pill icon="time-outline" label="Pôr hora" onPress={() => update({ when_date: at(9 * 60), has_when_time: true })} />
      ) : (
        <>
          {/* Mudar o início leva a tarefa inteira; o fim muda a duração. */}
          <TimeField label="Início" value={start} onChange={(m) => update({ when_date: at(m), has_when_time: true, duration: Math.min(span, 24 * 60 - m) })} />
          <Text variant="meta" color="textTertiary">–</Text>
          <TimeField label="Fim" value={Math.min(24 * 60, start + span)} from={start} onChange={(m) => update({ duration: m - start })} />
        </>
      )}
    </View>
  );
}

export function EditorBody({ task, onClose, onTrash, inline, schedule }: { task: Task; onClose: () => void; onTrash: () => void; inline?: boolean; schedule?: boolean }) {
  const c = useColors();
  const store = useStore();
  const { linger } = useFrame();
  const [step, setStep] = useState('');

  const update = (patch: Partial<Task>) => store.updateTask(task.id, patch);
  const whenDate = task.when_date ? new Date(task.when_date) : null;
  const today = startOfDay(new Date());
  const folders = live(store.folders).filter((f) => f.category !== ParaCategory.Archive && (!f.completed_at || f.id === task.folder_id)).sort(byOrder);
  const folder = folders.find((f) => f.id === task.folder_id);
  const headings = folder ? store.headings.filter((h) => h.folder_id === folder.id).sort((a, b) => a.sort_order - b.sort_order) : [];
  const heading = headings.find((h) => h.id === task.heading_id);
  const steps = store.checklist_items.filter((s) => s.task_id === task.id).sort((a, b) => a.sort_order - b.sort_order);
  const label = whenLabel(task);
  // No calendário, o dia e as horas ficam numa linha só, por cima dos outros.
  const scheduled = !!schedule && !!task.when_date && !task.when_bucket;

  // O "Quando": o botão muda (no calendário é só o dia), o menu é o mesmo.
  const whenMenu = (trigger: (open: (e: GestureResponderEvent) => void) => ReactNode) => (
    <Anchored width={300} trigger={trigger}>
      {(close) => {
        const set = (patch: Partial<Task>) => {
          close();
          update(patch);
        };
        return (
          <>
            <Menu>
              <MenuItem icon="star-outline" label="Hoje" onPress={() => set(when.today())} />
              <MenuItem icon="moon-outline" label="Esta noite" onPress={() => set(when.evening())} />
              <MenuItem icon="sunny-outline" label="Amanhã" onPress={() => set(when.tomorrow())} />
            </Menu>
            <Separator />
            <View style={{ padding: space[3] }}>
              <DatePicker
                value={whenDate}
                onChange={(d) => {
                  const keepTime = whenDate && task.has_when_time;
                  set(keepTime ? { when_date: new Date(d.getFullYear(), d.getMonth(), d.getDate(), whenDate.getHours(), whenDate.getMinutes()).toISOString(), when_bucket: null } : when.on(d));
                }}
              />
            </View>
            {whenDate && scheduled && (
              <>
                <Separator />
                <Menu>
                  <MenuItem
                    icon="sunny-outline"
                    label="Dia todo, sem hora"
                    checked={!task.has_when_time}
                    onPress={() =>
                      set(task.has_when_time ? { when_date: startOfDay(whenDate).toISOString(), has_when_time: false } : { when_date: new Date(whenDate.getFullYear(), whenDate.getMonth(), whenDate.getDate(), 9).toISOString(), has_when_time: true })
                    }
                  />
                </Menu>
              </>
            )}
            {whenDate && !scheduled && (
              <>
                <Separator />
                <View style={[styles.pills, { padding: space[2], paddingLeft: space[3], gap: space[2] }]}>
                  <Icon name="time-outline" size={15} color="textTertiary" />
                  {task.has_when_time ? (
                    <TimeField
                      label="Hora"
                      value={whenDate.getHours() * 60 + whenDate.getMinutes()}
                      onChange={(m) => update({ when_date: new Date(whenDate.getFullYear(), whenDate.getMonth(), whenDate.getDate(), Math.floor(m / 60), m % 60).toISOString(), has_when_time: true })}
                    />
                  ) : (
                    <Text variant="meta" color="textSecondary">Sem hora</Text>
                  )}
                  <View style={{ flex: 1 }} />
                  <Pill
                    label={task.has_when_time ? 'Tirar hora' : 'Pôr hora'}
                    onPress={() => update(task.has_when_time ? { when_date: startOfDay(whenDate).toISOString(), has_when_time: false } : { when_date: new Date(whenDate.getFullYear(), whenDate.getMonth(), whenDate.getDate(), 9).toISOString(), has_when_time: true })}
                  />
                </View>
              </>
            )}
            <Separator />
            <Menu>
              <MenuItem icon="archive-outline" label="Algum dia" checked={task.when_bucket === 'someday'} onPress={() => set(when.someday())} />
              {label && <MenuItem icon="close-circle-outline" label="Tirar data" onPress={() => set(when.clear())} />}
            </Menu>
          </>
        );
      }}
    </Anchored>
  );

  const body = (
    <>
      <View style={styles.editorHead}>
        <View style={{ paddingTop: 3 }}>
          <Checkbox
            checked={task.is_completed}
            onPress={() => {
              if (!task.is_completed) linger(task.id);
              store.toggleTask(task);
            }}
          />
        </View>
        <Field bare variant={inline ? 'rowStrong' : 'headline'} value={task.title} onChangeText={(title) => update({ title })} placeholder="Nova tarefa" multiline style={{ flex: 1 }} autoFocus={!task.title || inline} />
        {!inline && <IconButton icon="close" label="Fechar" onPress={onClose} />}
      </View>

      <Field bare value={task.notes} onChangeText={(notes) => update({ notes })} placeholder="Notas" multiline style={{ marginLeft: 30, minHeight: 44, color: c.textSecondary }} />

      {/* Os passos alinham com o título; o visto e o + ficam por baixo do visto da tarefa. */}
      <View>
        {steps.map((s) => (
          <View key={s.id} style={styles.step}>
            <View style={styles.gutterIcon}>
              <Checkbox size={15} checked={s.is_done} onPress={() => store.updateChecklistItem(s.id, { is_done: !s.is_done })} />
            </View>
            <Field bare value={s.title} onChangeText={(title) => store.updateChecklistItem(s.id, { title })} style={[{ flex: 1 }, s.is_done && { color: c.textTertiary }]} />
            <IconButton icon="close" label="Tirar passo" size={14} color="textTertiary" onPress={() => store.deleteChecklistItem(s.id)} />
          </View>
        ))}
        <View style={styles.step}>
          <View style={styles.gutterIcon}>
            <Icon name="add" size={15} color="textTertiary" />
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
            style={{ flex: 1 }}
          />
        </View>
      </View>

      {scheduled && (
        <>
          <Separator />
          <Schedule task={task} update={update} dateButton={whenMenu((open) => <Pill icon="calendar-outline" label={formatDue(task.when_date!, false)} active onPress={open} />)} />
        </>
      )}

      <Separator />

      <View style={styles.pills}>
        {!scheduled && whenMenu((open) => (
          <Pill icon={task.when_bucket === 'someday' ? 'archive-outline' : task.when_bucket === 'evening' ? 'moon-outline' : 'calendar-outline'} label={label ?? 'Quando'} active={!!label} onPress={open} />
        ))}

        <Anchored width={300} trigger={(open) => <Pill icon="flag-outline" label={task.deadline ? deadlineLabel(task.deadline) : 'Prazo'} active={!!task.deadline} onPress={open} />}>
          {(close) => (
            <>
              <View style={{ padding: space[3] }}>
                <DatePicker value={task.deadline ? new Date(task.deadline) : null} onChange={(d) => { close(); update({ deadline: startOfDay(d).toISOString() }); }} />
              </View>
              {task.deadline && (
                <>
                  <Separator />
                  <Menu>
                    <MenuItem icon="close-circle-outline" label="Tirar prazo" onPress={() => { close(); update({ deadline: null }); }} />
                  </Menu>
                </>
              )}
            </>
          )}
        </Anchored>

        <Anchored width={240} trigger={(open) => <Pill icon="repeat-outline" label={task.recurrence ? recurrenceName(task.recurrence) : 'Repetir'} active={!!task.recurrence} onPress={open} />}>
          {(close) => (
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
          )}
        </Anchored>

        <Anchored width={260} trigger={(open) => <Pill icon="folder-outline" label={folder ? (heading ? `${folder.name} › ${heading.title || 'Secção'}` : folder.name) : 'Pasta'} active={!!folder} onPress={open} />}>
          {(close) => (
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
          )}
        </Anchored>

        <Anchored width={220} trigger={(open) => <Pill icon="ellipsis-horizontal" label={task.priority < 4 ? `P${task.priority}` : ''} active={task.priority < 4} onPress={open} />}>
          {(close) => (
            <Menu>
              {([1, 2, 3, 4] as Priority[]).map((p) => (
                <MenuItem key={p} icon="flag-outline" label={p === 4 ? 'Sem prioridade' : `Prioridade ${p}`} checked={task.priority === p} onPress={() => { update({ priority: p }); close(); }} />
              ))}
            </Menu>
          )}
        </Anchored>

        <View style={{ marginLeft: 'auto' }}>
          <IconButton icon="trash-outline" label="Apagar" color="textTertiary" onPress={onTrash} />
        </View>
      </View>
    </>
  );

  if (inline) return <View style={[styles.editor, { padding: space[4] }]}>{body}</View>;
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
  tag: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: radius.xs, flexShrink: 0 },
  rowBody: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space[2] },
  // O título ganha sempre: a informação à direita encolhe primeiro, e nunca
  // passa de metade da linha.
  title: { flexGrow: 1, flexShrink: 1, flexBasis: 'auto', minWidth: 80 },
  rowMeta: { flexDirection: 'row', alignItems: 'center', gap: space[2], marginLeft: 'auto', flexShrink: 1, maxWidth: '55%', justifyContent: 'flex-end' },
  deadline: { flexDirection: 'row', alignItems: 'center', gap: 3, flexShrink: 0 },
  addRing: { width: 18, height: 18, borderRadius: 5, borderWidth: 1.5, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center' },
  hints: { flexDirection: 'row', gap: 4 },
  hint: { paddingHorizontal: 6, paddingVertical: 1, borderRadius: radius.sm },
  editor: { padding: space[5], gap: space[3] },
  card: { marginVertical: space[3], marginHorizontal: -space[2], borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth },
  editorHead: { flexDirection: 'row', alignItems: 'flex-start', gap: space[3] },
  step: { flexDirection: 'row', alignItems: 'center', gap: space[3], minHeight: 32 },
  gutterIcon: { width: 18, alignItems: 'center' },
  pills: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 2 },
  schedule: { flexDirection: 'row', alignItems: 'center', gap: space[2], minHeight: 44 },
});

