import { useCallback, useMemo } from 'react';
import { StyleSheet } from 'react-native';

import { sameDay } from '@/lib/dates';
import { byListOrder } from '@/lib/lists';
import { useStore } from '@/lib/store';
import type { Task } from '@/lib/types';

import { useCard } from './cardState';
import { dayKey, shortDay } from './draft';
import { Glyph } from './Glyphs';
import { Press, Words } from './kit';
import { C } from './look';
import { TaskRow, type RowLook } from './TaskRow';

export const dayOf = (t: Task) => (t.when_date ? dayKey(new Date(t.when_date)) : '');
export const hourOf = (t: Task) => (t.has_when_time && t.when_date ? new Date(t.when_date).toTimeString().slice(0, 5) : '');
/** "sex 18"; vazio, sem dia. */
export const shortDayOf = (t: Task) => (t.when_date ? shortDay(dayOf(t)) : '');

/** Feita hoje: fica à vista, riscada, no fim da lista. */
export const doneOn = (t: Task, now: Date) => !t.deleted_at && t.is_completed && !!t.completed_at && sameDay(new Date(t.completed_at), now);

const late = (key: string) => key || '99';
/** As por fazer primeiro; entre elas, as que têm hora, por horas. */
export const byHour = (a: Task, b: Task) => Number(a.is_completed) - Number(b.is_completed) || late(hourOf(a)).localeCompare(late(hourOf(b))) || byListOrder(a, b);
/** As por fazer primeiro, da mais próxima para a que não tem dia. */
export const byDay = (a: Task, b: Task) => Number(a.is_completed) - Number(b.is_completed) || late(dayOf(a)).localeCompare(late(dayOf(b))) || byHour(a, b);

/** As linhas das tarefas: o projeto e as subtarefas de cada uma, e o cartão que as abre. */
export function useTaskRows() {
  const { folders, checklist_items, toggleTask } = useStore();
  const { open, edit } = useCard();
  const steps = useMemo(() => {
    const map = new Map<string, { done: number; total: number }>();
    for (const i of checklist_items) {
      const s = map.get(i.task_id) ?? { done: 0, total: 0 };
      map.set(i.task_id, { done: s.done + Number(i.is_done), total: s.total + 1 });
    }
    return map;
  }, [checklist_items]);
  const places = useMemo(() => new Map(folders.map((f) => [f.id, f])), [folders]);
  const editing = open?.id;
  return useCallback(
    (task: Task, right: string, look?: RowLook) => (
      <TaskRow
        key={task.id}
        task={task}
        folder={task.folder_id ? places.get(task.folder_id) : undefined}
        steps={steps.get(task.id)}
        right={right}
        look={look}
        editing={editing === task.id}
        onToggle={toggleTask}
        onEdit={edit}
      />
    ),
    [places, steps, editing, toggleTask, edit],
  );
}

/** O sítio de uma coisa que ainda não existe: tocar cria-a. */
export function Dashed({ title, label, onPress }: { title: string; label?: string; onPress: () => void }) {
  return (
    <Press onPress={onPress} accessibilityLabel={label} style={styles.dashed}>
      <Words size={14} color={C.sec}>{title}</Words>
      <Glyph name="plus" size={18} color={C.sec} />
    </Press>
  );
}

const styles = StyleSheet.create({
  dashed: { height: 48, borderRadius: 16, borderWidth: 1, borderStyle: 'dashed', borderColor: C.dashed, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
});
