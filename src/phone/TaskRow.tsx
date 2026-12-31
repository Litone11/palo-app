import { memo } from 'react';
import { StyleSheet, View } from 'react-native';

import { recurrenceName, type Folder, type Task } from '@/lib/types';

import { Press, Tick, Words } from './kit';
import { C, toneOf } from './look';

/** Como a linha se adapta ao sítio: só o nome (`bare`), a cor calma (`plain`, sem dizer o projeto) ou outra altura. */
export type RowLook = { bare?: boolean; plain?: boolean; height?: number };

type Props = {
  task: Task;
  folder?: Folder;
  /** Subtarefas feitas e no total. */
  steps?: { done: number; total: number };
  /** À direita: a hora, ou o dia se já passou. */
  right?: string;
  /** Está aberta no cartão. */
  editing: boolean;
  look?: RowLook;
  onToggle: (task: Task) => void;
  onEdit: (id: string) => void;
};

const lasts = (minutes: number) => {
  const [h, m] = [Math.floor(minutes / 60), minutes % 60];
  return [h ? `${h} h` : '', m ? `${m} min` : ''].filter(Boolean).join(' ');
};

/** Uma tarefa na lista: o visto à esquerda; o resto da linha abre-a no cartão. */
export const TaskRow = memo(function TaskRow({ task, folder, steps, right, editing, look, onToggle, onEdit }: Props) {
  const tone = toneOf(folder);
  const soft = look?.plain ? C.sec : tone.soft;
  const done = task.is_completed;
  const meta = look?.bare ? '' : [
    look?.plain ? '' : folder?.name,
    task.recurrence && recurrenceName(task.recurrence),
    task.duration && task.has_when_time ? lasts(task.duration) : '',
    steps?.total ? `${steps.done} de ${steps.total} ${steps.total === 1 ? 'subtarefa' : 'subtarefas'}` : '',
  ].filter(Boolean).join(', ');
  const title = task.title || 'Sem nome';
  return (
    <View style={[styles.row, done ? styles.done : { backgroundColor: look?.plain ? C.card : tone.fill, minHeight: look?.height ?? 60 }]}>
      <Tick on={done} ring={tone.ring} label={`Concluir ${title}`} onPress={() => onToggle(task)} style={styles.tick} />
      <Press
        onPress={() => onEdit(task.id)}
        accessibilityLabel={['Editar ' + title, !done && right, !done && task.priority < 4 && `P${task.priority}`, !done && meta].filter(Boolean).join(', ')}
        style={styles.body}>
        <View style={styles.words}>
          <Words line={20} weight={done ? 'regular' : 'medium'} color={done ? C.sec : C.ink} numberOfLines={3} style={done && { textDecorationLine: 'line-through' }}>{title}</Words>
          {!done && !!meta && <Words size={13} line={17} color={soft} numberOfLines={1}>{meta}</Words>}
        </View>
        {!done && task.priority < 4 && (
          <View style={[styles.badge, { backgroundColor: tone.edge }]}><Words size={12} line={16} weight="bold">{`P${task.priority}`}</Words></View>
        )}
        {!done && !!right && <Words size={14} line={20} color={soft} style={styles.right}>{right}</Words>}
      </Press>
      {editing && <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.mark, { borderColor: tone.ring }]} />}
    </View>
  );
});

const styles = StyleSheet.create({
  row: { borderRadius: 18, flexDirection: 'row', alignItems: 'stretch' },
  done: { minHeight: 48 },
  tick: { minHeight: 48 },
  body: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 12, paddingRight: 16 },
  words: { flex: 1, minWidth: 0, gap: 3, paddingVertical: 10 },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  right: { fontVariant: ['tabular-nums'] },
  mark: { borderRadius: 18, borderWidth: 2 },
});
