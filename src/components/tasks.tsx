import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { addDays, formatDue, isOverdue, startOfDay } from '@/lib/dates';
import { parseQuickAdd } from '@/lib/quickAdd';
import { byOrder, live, useStore } from '@/lib/store';
import { ParaCategory, recurrenceName, type Priority, type Recurrence, type Task } from '@/lib/types';
import { useTrash } from '@/lib/useTrash';
import { layout, radius, space, tabular } from '@/theme/tokens';
import { useColors } from '@/theme/theme';
import { Anchored, Field, Icon, IconButton, Menu, MenuItem, Pill, Separator, Sheet, Text, Touchable, useIsWide } from '@/ui';

import { DatePicker } from './DatePicker';

/** O visto: um círculo fino, que a prioridade pinta. */
export function Checkbox({ checked, priority, onPress }: { checked: boolean; priority: Priority; onPress: () => void }) {
  const c = useColors();
  const ring = priority === 1 ? c.danger : priority === 2 ? c.warning : priority === 3 ? c.accent : c.textQuaternary;
  return (
    <Pressable
      onPress={onPress}
      hitSlop={12}
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      style={[styles.check, { borderColor: checked ? c.accent : ring, backgroundColor: checked ? c.accent : 'transparent' }]}>
      {checked && <Icon name="checkmark" size={12} color="onAccent" />}
    </Pressable>
  );
}

/**
 * Uma tarefa numa lista. Sem bordas nem caixas: o visto, o título, e à
 * direita só o que ajuda a decidir — o prazo, a pasta, pequenos ícones.
 */
export function TaskRow({ task, showFolder = true, onOpen }: { task: Task; showFolder?: boolean; onOpen: (t: Task) => void }) {
  const { toggleTask, folders, tasks } = useStore();
  // No telemóvel não há largura para a pasta: fica só a data, que é o que decide.
  const wide = useIsWide();
  const folder = showFolder && wide && task.folder_id ? folders.find((f) => f.id === task.folder_id) : undefined;
  const subtasks = tasks.filter((t) => t.parent_id === task.id && !t.deleted_at);
  const overdue = isOverdue(task);

  return (
    <Touchable onPress={() => onOpen(task)} style={styles.row} accessibilityRole="button" accessibilityLabel={task.title}>
      <Checkbox checked={task.is_completed} priority={task.priority} onPress={() => toggleTask(task)} />
      <View style={styles.rowBody}>
        <Text
          variant="row"
          color={task.is_completed ? 'textTertiary' : 'text'}
          style={[styles.title, task.is_completed && { textDecorationLine: 'line-through' }]}
          numberOfLines={1}>
          {task.title || 'Nova tarefa'}
        </Text>
        <View style={styles.rowMeta}>
          {task.notes ? <Icon name="document-text-outline" size={13} color="textTertiary" /> : null}
          {subtasks.length > 0 && (
            <Text variant="meta" color="textTertiary" style={tabular}>{subtasks.filter((s) => s.is_completed).length}/{subtasks.length}</Text>
          )}
          {task.recurrence && <Icon name="repeat" size={13} color="textTertiary" />}
          {folder && <Text variant="meta" color="textTertiary" numberOfLines={1} style={{ flexShrink: 1 }}>{folder.name}</Text>}
          {task.due_date && (
            <Text variant="meta" color={overdue ? 'danger' : 'textTertiary'} numberOfLines={1} style={[tabular, { flexShrink: 0 }]}>{formatDue(task.due_date, task.has_due_time)}</Text>
          )}
        </View>
      </View>
    </Touchable>
  );
}

/**
 * "Nova tarefa", escrita em linguagem natural. O que a app percebe aparece
 * logo à direita, para se ver antes de carregar no Enter.
 */
export function QuickAdd({ folderId, noteId, defaultDue, placeholder }: { folderId?: string | null; noteId?: string; defaultDue?: Date | null; placeholder?: string }) {
  const c = useColors();
  const { addTask, folders } = useStore();
  const [text, setText] = useState('');
  const [focused, setFocused] = useState(false);
  const parsed = text.trim() ? parseQuickAdd(text, live(folders)) : null;
  const hints = parsed
    ? [
        parsed.due_date && formatDue(parsed.due_date, parsed.has_due_time),
        parsed.folder_id && folders.find((f) => f.id === parsed.folder_id)?.name,
        parsed.priority < 4 && `P${parsed.priority}`,
        parsed.recurrence && recurrenceName(parsed.recurrence),
      ].filter(Boolean)
    : [];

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
    <View style={styles.row}>
      <View style={[styles.addRing, { borderColor: focused ? c.accent : c.textQuaternary }]}>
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

const repeatOptions = (due: Date): (Recurrence | null)[] => [
  null,
  { kind: 'daily' },
  { kind: 'weekdays' },
  { kind: 'weekly', weekday: due.getDay() + 1 },
  { kind: 'monthly', day: due.getDate() },
];

/**
 * O editor de uma tarefa. O título e as notas escrevem-se no sítio, sem
 * caixas; o resto são pílulas discretas que abrem um popover cada.
 */
export function TaskEditor({ taskId, onClose }: { taskId: string | null; onClose: () => void }) {
  const store = useStore();
  const trash = useTrash();
  const task = store.tasks.find((t) => t.id === taskId);
  const [last, setLast] = useState<Task | undefined>(task);
  if (task && task !== last) setLast(task);
  const shown = task ?? last;

  return (
    <Sheet open={!!task} onClose={onClose}>
      {shown && <EditorBody task={shown} onClose={onClose} onTrash={() => { trash('tasks', shown.id); onClose(); }} />}
    </Sheet>
  );
}

function EditorBody({ task, onClose, onTrash }: { task: Task; onClose: () => void; onTrash: () => void }) {
  const c = useColors();
  const store = useStore();
  const [subtask, setSubtask] = useState('');

  const update = (patch: Partial<Task>) => store.updateTask(task.id, patch);
  const due = task.due_date ? new Date(task.due_date) : null;
  const today = startOfDay(new Date());
  const setDay = (d: Date | null) => {
    if (!d) return update({ due_date: null, has_due_time: false });
    const keep = due && task.has_due_time ? new Date(d.getFullYear(), d.getMonth(), d.getDate(), due.getHours(), due.getMinutes()) : startOfDay(d);
    update({ due_date: keep.toISOString() });
  };
  const folders = live(store.folders).filter((f) => f.category !== ParaCategory.Archive).sort(byOrder);
  const folder = folders.find((f) => f.id === task.folder_id);
  const subtasks = store.tasks.filter((t) => t.parent_id === task.id && !t.deleted_at);

  return (
    <ScrollView contentContainerStyle={styles.editor} keyboardShouldPersistTaps="handled">
      <View style={styles.editorHead}>
        <View style={{ paddingTop: 4 }}>
          <Checkbox checked={task.is_completed} priority={task.priority} onPress={() => store.toggleTask(task)} />
        </View>
        <Field bare variant="headline" value={task.title} onChangeText={(title) => update({ title })} placeholder="Nova tarefa" multiline style={{ flex: 1 }} autoFocus={!task.title} />
        <IconButton icon="close" label="Fechar" onPress={onClose} />
      </View>

      <Field
        bare
        variant="row"
        value={task.notes}
        onChangeText={(notes) => update({ notes })}
        placeholder="Notas"
        multiline
        style={{ marginLeft: 32, minHeight: 48, color: c.textSecondary }}
      />

      {!task.parent_id && (
        <View style={{ marginLeft: 24 }}>
          {subtasks.map((s) => (
            <View key={s.id} style={styles.subtask}>
              <Checkbox checked={s.is_completed} priority={4} onPress={() => store.toggleTask(s)} />
              <Field bare value={s.title} onChangeText={(title) => store.updateTask(s.id, { title })} style={{ flex: 1 }} />
              <IconButton icon="close" label="Tirar passo" size={14} color="textTertiary" onPress={() => store.trash('tasks', s.id)} />
            </View>
          ))}
          <View style={styles.subtask}>
            <Icon name="add" size={16} color="textTertiary" />
            <Field
              bare
              value={subtask}
              onChangeText={setSubtask}
              placeholder="Passo"
              submitBehavior="submit"
              onSubmitEditing={() => {
                if (!subtask.trim()) return;
                store.addTask({ title: subtask.trim(), parent_id: task.id, folder_id: task.folder_id });
                setSubtask('');
              }}
              style={{ flex: 1 }}
            />
          </View>
        </View>
      )}

      <Separator />

      <View style={styles.pills}>
        <Anchored width={300} trigger={(open) => <Pill icon="calendar-outline" label={task.due_date ? formatDue(task.due_date, task.has_due_time) : 'Quando'} active={!!due} onPress={open} />}>
          {(close) => {
            const pick = (d: Date | null) => {
              close();
              setDay(d);
            };
            return (
              <>
                <Menu>
                  <MenuItem icon="star" label="Hoje" onPress={() => pick(today)} />
                  <MenuItem icon="sunny-outline" label="Amanhã" onPress={() => pick(addDays(today, 1))} />
                  <MenuItem icon="calendar-outline" label="Próxima semana" onPress={() => pick(addDays(today, ((8 - today.getDay()) % 7) || 7))} />
                </Menu>
                <Separator />
                <View style={{ padding: space[3] }}>
                  <DatePicker value={due} onChange={pick} />
                </View>
                {due && (
                  <>
                    <Separator />
                    <View style={[styles.pills, { padding: space[2] }]}>
                      {[null, 9, 13, 18].map((h) => (
                        <Pill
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
                    <Separator />
                    <Menu>
                      <MenuItem icon="close-circle-outline" label="Tirar data" onPress={() => pick(null)} />
                    </Menu>
                  </>
                )}
              </>
            );
          }}
        </Anchored>

        <Anchored width={240} trigger={(open) => <Pill icon="repeat" label={task.recurrence ? recurrenceName(task.recurrence) : 'Repetir'} active={!!task.recurrence} onPress={open} />}>
          {(close) => (
            <Menu>
              {repeatOptions(due ?? today).map((r) => (
                <MenuItem
                  key={r ? r.kind : 'none'}
                  label={r ? recurrenceName(r) : 'Não repete'}
                  checked={r ? task.recurrence?.kind === r.kind : !task.recurrence}
                  onPress={() => {
                    update({ recurrence: r, ...(r && !task.due_date ? { due_date: today.toISOString() } : {}) });
                    close();
                  }}
                />
              ))}
            </Menu>
          )}
        </Anchored>

        <Anchored width={220} trigger={(open) => <Pill icon="flag-outline" label={task.priority < 4 ? `P${task.priority}` : 'Prioridade'} active={task.priority < 4} onPress={open} />}>
          {(close) => (
            <Menu>
              {([1, 2, 3, 4] as Priority[]).map((p) => (
                <MenuItem
                  key={p}
                  icon="flag"
                  label={p === 4 ? 'Sem prioridade' : `Prioridade ${p}`}
                  checked={task.priority === p}
                  onPress={() => {
                    update({ priority: p });
                    close();
                  }}
                />
              ))}
            </Menu>
          )}
        </Anchored>

        <Anchored width={260} trigger={(open) => <Pill icon={folder ? undefined : 'folder-outline'} tint={folder?.color_hex} label={folder?.name ?? 'Pasta'} active={!!folder} onPress={open} />}>
          {(close) => (
            <Menu>
              <MenuItem icon="file-tray-outline" label="Nenhuma" checked={!task.folder_id} onPress={() => { update({ folder_id: null }); close(); }} />
              {folders.map((f) => (
                <MenuItem key={f.id} tint={f.color_hex} label={f.name || 'Sem nome'} checked={task.folder_id === f.id} onPress={() => { update({ folder_id: f.id }); close(); }} />
              ))}
            </Menu>
          )}
        </Anchored>

        <View style={{ flex: 1 }} />
        <IconButton icon="trash-outline" label="Apagar" color="textTertiary" onPress={onTrash} />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  check: { width: 18, height: 18, borderRadius: 9, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[3], minHeight: layout.rowHeight - 4, paddingHorizontal: space[2], paddingVertical: 6 },
  rowBody: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space[3] },
  // O título ganha sempre: a informação à direita encolhe primeiro, e nunca
  // passa de metade da linha.
  title: { flexGrow: 1, flexShrink: 1, flexBasis: 'auto', minWidth: 80 },
  rowMeta: { flexDirection: 'row', alignItems: 'center', gap: space[2], marginLeft: 'auto', flexShrink: 1, maxWidth: '50%', justifyContent: 'flex-end' },
  addRing: { width: 18, height: 18, borderRadius: 9, borderWidth: 1.5, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center' },
  hints: { flexDirection: 'row', gap: 4 },
  hint: { paddingHorizontal: 6, paddingVertical: 1, borderRadius: radius.sm },
  editor: { padding: space[5], gap: space[3] },
  editorHead: { flexDirection: 'row', alignItems: 'flex-start', gap: space[3] },
  subtask: { flexDirection: 'row', alignItems: 'center', gap: space[3], minHeight: 34, paddingLeft: 8 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 2 },
});
