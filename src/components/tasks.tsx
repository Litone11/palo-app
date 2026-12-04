import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { addDays, formatDue, isOverdue, startOfDay } from '@/lib/dates';
import { parseQuickAdd } from '@/lib/quickAdd';
import { live, useStore } from '@/lib/store';
import { ParaCategory, recurrenceName, type Priority, type Recurrence, type Task } from '@/lib/types';
import { radius, space } from '@/theme/palette';
import { useColors } from '@/theme/theme';

import { DatePicker } from './DatePicker';
import { Button, Chip, Dot, Field, IconButton, T, useIsWide } from './ui';

export function Checkbox({ checked, priority, onPress }: { checked: boolean; priority: Priority; onPress: () => void }) {
  const c = useColors();
  const ring = priority === 1 ? c.priority1 : priority === 2 ? c.priority2 : priority === 3 ? c.priority3 : c.lineStrong;
  return (
    <Pressable onPress={onPress} hitSlop={10} accessibilityRole="checkbox" accessibilityState={{ checked }} style={[styles.check, { borderColor: checked ? c.accent : ring, backgroundColor: checked ? c.accent : 'transparent' }]}>
      {checked && <Ionicons name="checkmark" size={13} color={c.onAccent} />}
    </Pressable>
  );
}

/** Uma tarefa numa lista: visto, título e o que ajuda a decidir — data, pasta, subtarefas. */
export function TaskRow({ task, showFolder = true, onOpen }: { task: Task; showFolder?: boolean; onOpen: (t: Task) => void }) {
  const c = useColors();
  const { toggleTask, folders, tasks } = useStore();
  const folder = showFolder && task.folder_id ? folders.find((f) => f.id === task.folder_id) : undefined;
  const subtasks = tasks.filter((t) => t.parent_id === task.id && !t.deleted_at);
  const overdue = isOverdue(task);

  return (
    <Pressable
      onPress={() => onOpen(task)}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [styles.row, { borderBottomColor: c.rowLine }, (pressed || hovered) && { backgroundColor: c.selection }]}>
      <Checkbox checked={task.is_completed} priority={task.priority} onPress={() => toggleTask(task)} />
      <View style={{ flex: 1, gap: 3 }}>
        <T variant="row" tone={task.is_completed ? 'textFaint' : 'textRow'} style={task.is_completed && { textDecorationLine: 'line-through' }} numberOfLines={2}>
          {task.title || 'Sem título'}
        </T>
        {(task.due_date || folder || subtasks.length > 0 || task.recurrence || task.notes) && (
          <View style={styles.meta}>
            {task.due_date && (
              <View style={styles.metaItem}>
                <Ionicons name="calendar-clear-outline" size={12} color={overdue ? c.overdue : c.textMuted} />
                <T variant="caption" tone={overdue ? 'overdue' : 'textMuted'}>{formatDue(task.due_date, task.has_due_time)}</T>
              </View>
            )}
            {task.recurrence && <Ionicons name="repeat" size={12} color={c.textMuted} />}
            {subtasks.length > 0 && (
              <View style={styles.metaItem}>
                <Ionicons name="git-branch-outline" size={12} color={c.textMuted} />
                <T variant="caption" tone="textMuted">{subtasks.filter((s) => s.is_completed).length}/{subtasks.length}</T>
              </View>
            )}
            {task.notes ? <Ionicons name="document-text-outline" size={12} color={c.textMuted} /> : null}
            {folder && (
              <View style={styles.metaItem}>
                <Dot color={folder.color_hex} size={7} />
                <T variant="caption" tone="textMuted" numberOfLines={1}>{folder.name}</T>
              </View>
            )}
          </View>
        )}
      </View>
    </Pressable>
  );
}

/** A caixa de "Nova tarefa", com linguagem natural: "amanhã 15h p1 #casa". */
export function QuickAdd({ folderId, noteId, defaultDue, placeholder }: { folderId?: string | null; noteId?: string; defaultDue?: Date | null; placeholder?: string }) {
  const c = useColors();
  const { addTask, folders } = useStore();
  const [text, setText] = useState('');
  const parsed = text.trim() ? parseQuickAdd(text, live(folders)) : null;
  const hint = parsed && (parsed.due_date || parsed.folder_id || parsed.priority < 4 || parsed.recurrence)
    ? [
        parsed.due_date && formatDue(parsed.due_date, parsed.has_due_time),
        parsed.folder_id && folders.find((f) => f.id === parsed.folder_id)?.name,
        parsed.priority < 4 && `P${parsed.priority}`,
        parsed.recurrence && recurrenceName(parsed.recurrence),
      ].filter(Boolean).join(' · ')
    : null;

  const submit = () => {
    if (!parsed || !parsed.title) return;
    addTask({
      ...parsed,
      folder_id: parsed.folder_id ?? folderId ?? null,
      note_id: noteId ?? null,
      due_date: parsed.due_date ?? (defaultDue ? defaultDue.toISOString() : null),
    });
    setText('');
  };

  return (
    <View style={[styles.quick, { backgroundColor: c.field, borderColor: c.line }]}>
      <Ionicons name="add" size={20} color={c.accentText} />
      <Field
        value={text}
        onChangeText={setText}
        onSubmitEditing={submit}
        submitBehavior="submit"
        returnKeyType="done"
        placeholder={placeholder ?? 'Nova tarefa — "amanhã 15h p1 #projeto"'}
        style={styles.quickField}
      />
      {hint && <T variant="caption" tone="accentText" numberOfLines={1} style={{ maxWidth: 200 }}>{hint}</T>}
    </View>
  );
}

const priorities: Priority[] = [1, 2, 3, 4];
const recurrences: (Recurrence | null)[] = [null, { kind: 'daily' }, { kind: 'weekdays' }];

/**
 * O editor de uma tarefa. No telemóvel é uma folha que sobe; nos ecrãs
 * largos, uma janela ao centro.
 */
export function TaskEditor({ taskId, onClose }: { taskId: string | null; onClose: () => void }) {
  const c = useColors();
  const wide = useIsWide();
  const insets = useSafeAreaInsets();
  const store = useStore();
  const task = store.tasks.find((t) => t.id === taskId);
  const [picking, setPicking] = useState(false);
  const [subtask, setSubtask] = useState('');
  if (!task) return null;

  const update = (patch: Partial<Task>) => store.updateTask(task.id, patch);
  const due = task.due_date ? new Date(task.due_date) : null;
  const setDay = (d: Date | null) => {
    if (!d) return update({ due_date: null, has_due_time: false });
    const keep = due && task.has_due_time ? new Date(d.getFullYear(), d.getMonth(), d.getDate(), due.getHours(), due.getMinutes()) : startOfDay(d);
    update({ due_date: keep.toISOString() });
  };
  const today = startOfDay(new Date());
  const folders = live(store.folders).filter((f) => f.category !== ParaCategory.Archive);
  const subtasks = store.tasks.filter((t) => t.parent_id === task.id && !t.deleted_at);
  const weekly: Recurrence = { kind: 'weekly', weekday: (due ?? today).getDay() + 1 };
  const monthly: Recurrence = { kind: 'monthly', day: (due ?? today).getDate() };

  return (
    <Modal visible transparent animationType={wide ? 'fade' : 'slide'} onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[styles.backdrop, wide ? styles.center : styles.bottom]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Fechar" />
        <View style={[styles.sheet, { backgroundColor: c.card, borderColor: c.line, paddingBottom: insets.bottom + space.lg }, wide ? styles.sheetWide : styles.sheetPhone]}>
          <View style={styles.sheetHead}>
            <Checkbox checked={task.is_completed} priority={task.priority} onPress={() => store.toggleTask(task)} />
            <Field value={task.title} onChangeText={(title) => update({ title })} placeholder="Título" style={styles.titleField} multiline />
            <IconButton icon="close" label="Fechar" onPress={onClose} />
          </View>
          <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={{ gap: space.lg }} keyboardShouldPersistTaps="handled">
            <View style={{ gap: space.sm }}>
              <T variant="eyebrow" tone="textMuted">Data</T>
              <View style={styles.chips}>
                <Chip label="Hoje" active={!!due && due.toDateString() === today.toDateString()} onPress={() => setDay(today)} />
                <Chip label="Amanhã" active={!!due && due.toDateString() === addDays(today, 1).toDateString()} onPress={() => setDay(addDays(today, 1))} />
                <Chip label="Próx. semana" onPress={() => setDay(addDays(today, ((8 - today.getDay()) % 7) || 7))} />
                <Chip label={due ? formatDue(task.due_date!, task.has_due_time) : 'Escolher…'} icon="calendar-outline" active={picking} onPress={() => setPicking(!picking)} />
                {due && <Chip label="Sem data" icon="close" onPress={() => setDay(null)} />}
              </View>
              {picking && (
                <View style={[styles.inset, { borderColor: c.line, backgroundColor: c.cardRaised }]}>
                  <DatePicker value={due} onChange={(d) => { setDay(d); setPicking(false); }} />
                </View>
              )}
              {due && (
                <View style={styles.chips}>
                  {[null, 9, 13, 18].map((h) => (
                    <Chip
                      key={String(h)}
                      label={h === null ? 'Sem hora' : `${h}:00`}
                      active={h === null ? !task.has_due_time : task.has_due_time && due.getHours() === h && due.getMinutes() === 0}
                      onPress={() => {
                        const d = h === null ? startOfDay(due) : new Date(due.getFullYear(), due.getMonth(), due.getDate(), h);
                        update({ due_date: d.toISOString(), has_due_time: h !== null });
                      }}
                    />
                  ))}
                </View>
              )}
            </View>

            <View style={{ gap: space.sm }}>
              <T variant="eyebrow" tone="textMuted">Repetir</T>
              <View style={styles.chips}>
                {[...recurrences, weekly, monthly].map((r) => (
                  <Chip
                    key={r ? r.kind : 'none'}
                    label={r ? recurrenceName(r) : 'Não repete'}
                    icon={r ? 'repeat' : undefined}
                    active={r ? task.recurrence?.kind === r.kind : !task.recurrence}
                    onPress={() => update({ recurrence: r, ...(r && !task.due_date ? { due_date: today.toISOString() } : {}) })}
                  />
                ))}
              </View>
            </View>

            <View style={{ gap: space.sm }}>
              <T variant="eyebrow" tone="textMuted">Prioridade</T>
              <View style={styles.chips}>
                {priorities.map((p) => (
                  <Chip key={p} label={`P${p}`} icon="flag" active={task.priority === p} onPress={() => update({ priority: p })} />
                ))}
              </View>
            </View>

            <View style={{ gap: space.sm }}>
              <T variant="eyebrow" tone="textMuted">Pasta</T>
              <View style={styles.chips}>
                <Chip label="Nenhuma" active={!task.folder_id} onPress={() => update({ folder_id: null })} />
                {folders.map((f) => (
                  <Chip key={f.id} label={f.name} color={f.color_hex} active={task.folder_id === f.id} onPress={() => update({ folder_id: f.id })} />
                ))}
              </View>
            </View>

            {!task.parent_id && (
              <View style={{ gap: space.xs }}>
                <T variant="eyebrow" tone="textMuted">Subtarefas</T>
                {subtasks.map((s) => (
                  <View key={s.id} style={styles.subtask}>
                    <Checkbox checked={s.is_completed} priority={4} onPress={() => store.toggleTask(s)} />
                    <Field value={s.title} onChangeText={(title) => store.updateTask(s.id, { title })} style={styles.subField} />
                    <IconButton icon="trash-outline" label="Apagar subtarefa" size={16} onPress={() => store.trash('tasks', s.id)} />
                  </View>
                ))}
                <Field
                  value={subtask}
                  onChangeText={setSubtask}
                  placeholder="Adicionar subtarefa"
                  submitBehavior="submit"
                  onSubmitEditing={() => {
                    if (!subtask.trim()) return;
                    store.addTask({ title: subtask.trim(), parent_id: task.id, folder_id: task.folder_id });
                    setSubtask('');
                  }}
                />
              </View>
            )}

            <View style={{ gap: space.sm }}>
              <T variant="eyebrow" tone="textMuted">Notas</T>
              <Field value={task.notes} onChangeText={(notes) => update({ notes })} placeholder="Detalhes, links, contexto…" multiline style={{ minHeight: 90, textAlignVertical: 'top' }} />
            </View>

            <View style={[styles.chips, { justifyContent: 'space-between' }]}>
              <Text style={{ color: c.textFaint, fontSize: 12 }}>Guardado automaticamente</Text>
              <Button title="Apagar" kind="danger" icon="trash-outline" onPress={() => { store.trash('tasks', task.id); onClose(); }} />
            </View>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  check: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, paddingVertical: 11, paddingHorizontal: space.md, borderBottomWidth: StyleSheet.hairlineWidth },
  meta: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 10 },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 4, maxWidth: 220 },
  quick: { flexDirection: 'row', alignItems: 'center', gap: space.sm, borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.md, paddingLeft: space.md, paddingRight: space.md },
  quickField: { flex: 1, borderWidth: 0, paddingHorizontal: 0, backgroundColor: 'transparent' },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' },
  center: { alignItems: 'center', justifyContent: 'center', padding: space.xl },
  bottom: { justifyContent: 'flex-end' },
  sheet: { borderWidth: StyleSheet.hairlineWidth, padding: space.lg, gap: space.md },
  sheetWide: { width: '100%', maxWidth: 560, maxHeight: '88%', borderRadius: radius.lg },
  sheetPhone: { maxHeight: '92%', borderTopLeftRadius: 18, borderTopRightRadius: 18 },
  sheetHead: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
  titleField: { flex: 1, borderWidth: 0, backgroundColor: 'transparent', fontSize: 18, fontWeight: '600', paddingVertical: 0, paddingHorizontal: 0 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, alignItems: 'center' },
  inset: { borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.md, padding: space.md, maxWidth: 340 },
  subtask: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  subField: { flex: 1, borderWidth: 0, backgroundColor: 'transparent', paddingVertical: 6, paddingHorizontal: 0 },
});
