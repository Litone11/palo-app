import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useCapture } from '@/components/editing';
import { TaskSection } from '@/components/TaskList';
import { QuickAdd } from '@/components/tasks';
import { formatDue, monthGrid, monthLong, sameDay, startOfDay, weekdayLetters } from '@/lib/dates';
import { byListOrder, when } from '@/lib/lists';
import { live, noteTitle, useStore } from '@/lib/store';
import { radius, space, tabular } from '@/theme/tokens';
import { useColors } from '@/theme/theme';
import { Button, Empty, IconButton, ListRow, Icon, SectionHeader, Text, useIsWide } from '@/ui';

const weekdayNames = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];

/**
 * "Em breve" vista como mês: o que cai em cada dia, tarefas com data e prazos
 * de notas e projetos. Tocar num dia mostra-o por baixo, e o que se escreve
 * aí fica para esse dia.
 */
export function MonthView() {
  const c = useColors();
  const wide = useIsWide();
  const { tasks, notes, folders } = useStore();
  const today = startOfDay(new Date());
  const [cursor, setCursor] = useState({ year: today.getFullYear(), month: today.getMonth() });
  const [selected, setSelected] = useState(today);
  const days = monthGrid(cursor.year, cursor.month);
  useCapture(when.on(selected));

  const dated = tasks.filter((t) => !t.deleted_at && t.when_date);
  const onDay = (d: Date) => dated.filter((t) => sameDay(new Date(t.when_date!), d));
  const deadlines = (d: Date) => [
    ...live(notes).filter((n) => n.deadline && sameDay(new Date(n.deadline), d)).map((n) => ({ id: n.id, label: noteTitle(n), href: `/note/${n.id}`, color: c.textTertiary })),
    ...live(folders).filter((f) => f.deadline && sameDay(new Date(f.deadline), d)).map((f) => ({ id: f.id, label: f.name, href: `/folder/${f.id}`, color: c.textTertiary })),
  ];
  const shift = (n: number) => {
    const d = new Date(cursor.year, cursor.month + n, 1);
    setCursor({ year: d.getFullYear(), month: d.getMonth() });
  };
  const selectedTasks = onDay(selected).sort(byListOrder);
  const selectedDeadlines = deadlines(selected);
  const month = monthLong[cursor.month];

  const isCurrent = cursor.year === today.getFullYear() && cursor.month === today.getMonth();

  return (
    <>
      <View style={styles.bar}>
        <Text variant="headline" style={{ flex: 1 }}>
          {month[0].toUpperCase() + month.slice(1)}
          {cursor.year !== today.getFullYear() && <Text variant="headline" color="textTertiary">{` ${cursor.year}`}</Text>}
        </Text>
        {!isCurrent && <Button title="Hoje" onPress={() => { setCursor({ year: today.getFullYear(), month: today.getMonth() }); setSelected(today); }} />}
        <IconButton icon="chevron-back" label="Mês anterior" onPress={() => shift(-1)} />
        <IconButton icon="chevron-forward" label="Mês seguinte" onPress={() => shift(1)} />
      </View>
      <View style={styles.grid}>
        {(wide ? weekdayNames : weekdayLetters).map((w, i) => (
          <View key={i} style={styles.headCell}>
            <Text variant="label" color="textTertiary">{w}</Text>
          </View>
        ))}
        {days.map((d) => {
          const items = onDay(d);
          const extra = deadlines(d);
          const outside = d.getMonth() !== cursor.month;
          const isToday = sameDay(d, today);
          const isSel = sameDay(d, selected);
          const entries = [
            ...extra.map((e) => ({ key: e.id, label: e.label, color: e.color, done: false })),
            ...items.map((t) => ({ key: t.id, label: t.title, color: t.is_completed ? c.textQuaternary : c.textSecondary, done: t.is_completed })),
          ];
          return (
            <Pressable
              key={d.toISOString()}
              onPress={() => setSelected(d)}
              accessibilityRole="button"
              accessibilityState={{ selected: isSel }}
              accessibilityLabel={`${formatDue(d.toISOString(), false)}${entries.length ? `, ${entries.length} ${entries.length === 1 ? 'coisa' : 'coisas'}` : ''}`}
              style={[styles.cell, { height: wide ? 108 : 54, borderTopColor: c.separator }]}>
              {({ hovered }: { pressed: boolean; hovered?: boolean }) => (
                <View style={[styles.cellInner, isSel ? { backgroundColor: c.selected } : hovered ? { backgroundColor: c.hover } : null]}>
                  <View style={[styles.num, isToday && { backgroundColor: c.accent }]}>
                    <Text variant="meta" color={isToday ? 'onAccent' : outside ? 'textQuaternary' : 'textSecondary'} maxFontSizeMultiplier={1.3} style={[tabular, isToday && { fontWeight: '600' }]}>{d.getDate()}</Text>
                  </View>
                  {wide ? (
                    <View style={{ gap: 2, width: '100%' }}>
                      {entries.slice(0, 3).map((e) => (
                        <View key={e.key} style={styles.event}>
                          <View style={[styles.eventDot, { backgroundColor: e.color }]} />
                          <Text variant="meta" color={e.done ? 'textTertiary' : 'text'} numberOfLines={1} style={[{ fontSize: 12, flex: 1 }, e.done && { textDecorationLine: 'line-through' }]}>{e.label}</Text>
                        </View>
                      ))}
                      {entries.length > 3 && <Text variant="meta" color="textTertiary" style={{ fontSize: 11, paddingLeft: 4 }}>+{entries.length - 3}</Text>}
                    </View>
                  ) : (
                    <View style={{ flexDirection: 'row', gap: 3 }}>
                      {entries.slice(0, 3).map((e) => <View key={e.key} style={[styles.eventDot, { backgroundColor: e.color }]} />)}
                    </View>
                  )}
                </View>
              )}
            </Pressable>
          );
        })}
      </View>

      <SectionHeader title={formatDue(selected.toISOString(), false)} />
      {selectedDeadlines.map((e) => (
        <ListRow key={e.id} leading={<Icon name="flag-outline" size={16} color="textSecondary" />} title={`Prazo · ${e.label}`} onPress={() => router.navigate(e.href as never)} />
      ))}
      <TaskSection tasks={selectedTasks} context="upcoming">
        {wide && <QuickAdd key={selected.toISOString()} defaults={when.on(selected)} />}
      </TaskSection>
      {selectedTasks.length === 0 && selectedDeadlines.length === 0 && <Empty icon="calendar-clear-outline" />}
    </>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: space[1], marginBottom: space[2] },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  headCell: { width: `${100 / 7}%`, paddingVertical: space[2], paddingLeft: 6 },
  cell: { width: `${100 / 7}%`, borderTopWidth: StyleSheet.hairlineWidth, padding: 2 },
  cellInner: { flex: 1, borderRadius: radius.sm, padding: 4, alignItems: 'flex-start' },
  num: { minWidth: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', marginBottom: 2, paddingHorizontal: 4 },
  event: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 2 },
  eventDot: { width: 6, height: 6, borderRadius: 3 },
});
