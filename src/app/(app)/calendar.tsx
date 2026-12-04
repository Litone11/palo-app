import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useOpenTask } from '@/components/Shell';
import { QuickAdd, TaskRow } from '@/components/tasks';
import { Card, Dot, Empty, IconButton, Screen, Section, T, useIsWide } from '@/components/ui';
import { formatDue, monthGrid, monthLong, sameDay, startOfDay, weekdayLetters } from '@/lib/dates';
import { byDue, live, noteTitle, useStore } from '@/lib/store';
import { radius, space } from '@/theme/palette';
import { useColors } from '@/theme/theme';

const weekdayNames = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];

/** O mês, com o que cai em cada dia: tarefas com data e prazos de notas e projetos. */
export default function CalendarScreen() {
  const c = useColors();
  const wide = useIsWide();
  const openTask = useOpenTask();
  const { tasks, notes, folders } = useStore();
  const today = startOfDay(new Date());
  const [cursor, setCursor] = useState({ year: today.getFullYear(), month: today.getMonth() });
  const [selected, setSelected] = useState(today);
  const days = monthGrid(cursor.year, cursor.month);

  const dated = tasks.filter((t) => !t.deleted_at && !t.parent_id && t.due_date);
  const onDay = (d: Date) => dated.filter((t) => sameDay(new Date(t.due_date!), d));
  const deadlines = (d: Date) => [
    ...live(notes).filter((n) => n.deadline && sameDay(new Date(n.deadline), d)).map((n) => ({ id: n.id, label: noteTitle(n), href: `/note/${n.id}`, color: c.violet })),
    ...live(folders).filter((f) => f.deadline && sameDay(new Date(f.deadline), d)).map((f) => ({ id: f.id, label: f.name, href: `/folder/${f.id}`, color: f.color_hex })),
  ];
  const shift = (n: number) => {
    const d = new Date(cursor.year, cursor.month + n, 1);
    setCursor({ year: d.getFullYear(), month: d.getMonth() });
  };
  const selectedTasks = onDay(selected).sort(byDue);
  const selectedDeadlines = deadlines(selected);

  return (
    <Screen
      title={`${monthLong[cursor.month][0].toUpperCase()}${monthLong[cursor.month].slice(1)} ${cursor.year}`}
      subtitle="Calendário"
      maxWidth={1180}
      actions={
        <>
          <IconButton icon="chevron-back" label="Mês anterior" onPress={() => shift(-1)} />
          <Pressable onPress={() => { setCursor({ year: today.getFullYear(), month: today.getMonth() }); setSelected(today); }} style={[styles.todayBtn, { borderColor: c.lineStrong }]}>
            <T variant="label" tone="textSecondary">Hoje</T>
          </Pressable>
          <IconButton icon="chevron-forward" label="Mês seguinte" onPress={() => shift(1)} />
        </>
      }>
      <Card padded={false} style={{ overflow: 'hidden', marginTop: space.sm }}>
        <View style={styles.grid}>
          {(wide ? weekdayNames : weekdayLetters).map((w, i) => (
            <View key={i} style={[styles.headCell, { borderBottomColor: c.line }]}>
              <T variant="caption" tone="textFaint">{w}</T>
            </View>
          ))}
          {days.map((d) => {
            const items = onDay(d);
            const extra = deadlines(d);
            const outside = d.getMonth() !== cursor.month;
            const isToday = sameDay(d, today);
            const isSel = sameDay(d, selected);
            return (
              <Pressable
                key={d.toISOString()}
                onPress={() => setSelected(d)}
                style={[styles.cell, { height: wide ? 104 : 52, borderColor: c.rowLine }, isSel && { backgroundColor: c.selection }]}>
                <View style={[styles.num, isToday && { backgroundColor: c.accent }]}>
                  <Text style={{ fontSize: 12, fontWeight: isToday ? '700' : '500', color: isToday ? c.onAccent : outside ? c.textGhost : c.textSecondary }}>{d.getDate()}</Text>
                </View>
                {wide ? (
                  <View style={{ gap: 2, width: '100%' }}>
                    {[...extra.map((e) => ({ key: e.id, label: e.label, color: e.color, done: false })), ...items.map((t) => ({ key: t.id, label: t.title, color: folders.find((f) => f.id === t.folder_id)?.color_hex ?? c.accent, done: t.is_completed }))]
                      .slice(0, 3)
                      .map((e) => (
                        <View key={e.key} style={[styles.event, { backgroundColor: e.color + '22' }]}>
                          <Text numberOfLines={1} style={{ fontSize: 11, color: c.textRow, textDecorationLine: e.done ? 'line-through' : 'none', opacity: e.done ? 0.5 : 1 }}>{e.label}</Text>
                        </View>
                      ))}
                    {items.length + extra.length > 3 && <T variant="caption" tone="textFaint">+{items.length + extra.length - 3}</T>}
                  </View>
                ) : (
                  <View style={{ flexDirection: 'row', gap: 2, marginTop: 2 }}>
                    {[...extra, ...items].slice(0, 3).map((x) => <Dot key={x.id} color={'color' in x ? x.color : c.accent} size={5} />)}
                  </View>
                )}
              </Pressable>
            );
          })}
        </View>
      </Card>

      <Section title={formatDue(selected.toISOString(), false)} right={<T variant="caption" tone="textMuted">{selectedTasks.length} tarefas</T>} style={{ marginTop: space.lg }}>
        <Card padded={false} style={{ overflow: 'hidden' }}>
          <View style={{ padding: space.sm }}>
            <QuickAdd key={selected.toISOString()} defaultDue={selected} placeholder="Nova tarefa neste dia…" />
          </View>
          {selectedDeadlines.map((e) => (
            <Pressable key={e.id} onPress={() => router.navigate(e.href as never)} style={[styles.deadline, { borderBottomColor: c.rowLine }]}>
              <Ionicons name="flag-outline" size={16} color={e.color} />
              <T variant="row" tone="textRow">Prazo: {e.label}</T>
            </Pressable>
          ))}
          {selectedTasks.length === 0 && selectedDeadlines.length === 0 ? (
            <Empty icon="calendar-clear-outline" title="Dia livre" />
          ) : (
            selectedTasks.map((t) => <TaskRow key={t.id} task={t} onOpen={(x) => openTask(x.id)} />)
          )}
        </Card>
      </Section>
    </Screen>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  headCell: { width: `${100 / 7}%`, alignItems: 'center', paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth },
  cell: { width: `${100 / 7}%`, padding: 4, borderRightWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, alignItems: 'flex-start' },
  num: { minWidth: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', marginBottom: 2 },
  event: { borderRadius: 4, paddingHorizontal: 4, paddingVertical: 1 },
  todayBtn: { borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.sm, paddingHorizontal: 10, height: 30, justifyContent: 'center' },
  deadline: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 11, paddingHorizontal: space.md, borderBottomWidth: StyleSheet.hairlineWidth },
});
