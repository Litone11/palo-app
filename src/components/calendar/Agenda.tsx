import { Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { QuickAdd } from '@/components/tasks';
import { monthGrid, monthLong, sameDay, startOfDay } from '@/lib/dates';
import { when } from '@/lib/lists';
import { useStore } from '@/lib/store';
import { radius, space, tabular } from '@/theme/tokens';
import { useColors } from '@/theme/theme';
import { Icon, IconButton, Text } from '@/ui';

import { Ring } from './Chip';
import { measure, useCalendar } from './context';
import { clock, DEFAULT_SPAN, useCalendarDays, type Entry } from './model';

const letters = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D'];
const weekdayLong = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const capital = (s: string) => s[0].toUpperCase() + s.slice(1);
const smooth = Platform.OS === 'web' ? ({ transitionProperty: 'background-color', transitionDuration: '120ms' } as object) : null;

/**
 * O painel à direita do calendário: um mês pequeno para saltar para qualquer
 * dia, e por baixo a agenda do dia escolhido, com o que tem hora pela hora e
 * uma linha para acrescentar ("amanhã às 10 #site" funciona).
 */
export function Agenda({ month, onMonth, onPick }: { month: Date; onMonth: (n: number) => void; onPick: (d: Date) => void }) {
  const c = useColors();
  const { selected } = useCalendar();
  const dayOf = useCalendarDays();
  const today = startOfDay(new Date());
  const days = monthGrid(month.getFullYear(), month.getMonth());
  const { allDay, timed } = dayOf(selected);
  const entries = [...allDay, ...timed];
  const open = entries.filter((e) => !e.done).length;
  const isToday = sameDay(selected, today);

  return (
    <ScrollView style={[styles.panel, { borderColor: c.separator }]} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      {/* O mês pequeno. */}
      <View style={styles.miniHead}>
        <Text variant="control" style={{ flex: 1 }}>
          {capital(monthLong[month.getMonth()])}
          <Text variant="control" color="textTertiary" style={{ fontWeight: '400' }}>{` ${month.getFullYear()}`}</Text>
        </Text>
        <IconButton icon="chevron-back" size={14} label="Mês anterior" onPress={() => onMonth(-1)} />
        <IconButton icon="chevron-forward" size={14} label="Mês seguinte" onPress={() => onMonth(1)} />
      </View>
      <View style={styles.mini}>
        {letters.map((l, i) => (
          <View key={i} style={styles.miniCell}>
            <Text variant="meta" color="textTertiary" style={styles.miniLetter}>{l}</Text>
          </View>
        ))}
        {days.map((d) => {
          const outside = d.getMonth() !== month.getMonth();
          const isT = sameDay(d, today);
          const isSel = sameDay(d, selected);
          const busy = dayOf(d).allDay.length + dayOf(d).timed.length > 0;
          return (
            <Pressable key={d.toISOString()} onPress={() => onPick(d)} style={styles.miniCell} accessibilityRole="button" accessibilityState={{ selected: isSel }} accessibilityLabel={`${d.getDate()} de ${monthLong[d.getMonth()]}`}>
              {(state) => (
                <View
                  style={[
                    styles.miniDay,
                    smooth,
                    isT ? { backgroundColor: c.accent } : isSel ? { backgroundColor: c.well } : (state as { hovered?: boolean }).hovered && { backgroundColor: c.hover },
                  ]}>
                  <Text
                    variant="meta"
                    color={isT ? 'onAccent' : outside ? 'textQuaternary' : 'text'}
                    style={[tabular, styles.miniNum, (isT || isSel) && { fontWeight: '600' }]}>
                    {d.getDate()}
                  </Text>
                  <View style={[styles.busy, { backgroundColor: busy ? (isT ? c.onAccent : outside ? c.textQuaternary : c.textTertiary) : 'transparent' }]} />
                </View>
              )}
            </Pressable>
          );
        })}
      </View>

      <View style={[styles.rule, { backgroundColor: c.separator }]} />

      {/* O dia escolhido. */}
      <View style={styles.dayHead}>
        <Text variant="headline">{isToday ? 'Hoje' : weekdayLong[selected.getDay()]}</Text>
        <Text variant="meta" color="textTertiary">
          {`${isToday ? `${weekdayLong[selected.getDay()]}, ` : ''}${selected.getDate()} de ${monthLong[selected.getMonth()]}`}
          {entries.length ? `  ·  ${open ? `${open} por fazer` : 'tudo feito'}` : ''}
        </Text>
      </View>
      {entries.length === 0 ? (
        <View style={styles.empty}>
          <Icon name="sunny-outline" size={20} color="textQuaternary" />
          <Text variant="meta" color="textTertiary">Nada marcado.</Text>
          <Text variant="meta" color="textQuaternary" style={{ textAlign: 'center' }}>Arrasta nas horas da semana ou do dia para marcar uma tarefa com duração.</Text>
        </View>
      ) : (
        <View style={{ gap: 1 }}>
          {entries.map((e) => <AgendaRow key={e.key} entry={e} />)}
        </View>
      )}
      <View style={{ marginTop: space[2], marginHorizontal: -space[2] }}>
        <QuickAdd key={selected.toISOString()} defaults={when.on(selected)} placeholder={isToday ? 'Nova tarefa para hoje' : `Nova tarefa para ${weekdayLong[selected.getDay()].toLowerCase()}`} />
      </View>
    </ScrollView>
  );
}

/** Uma linha da agenda: a hora à esquerda, como numa agenda de papel. */
function AgendaRow({ entry }: { entry: Entry }) {
  const c = useColors();
  const { openEntry, openKey } = useCalendar();
  const { folders } = useStore();
  const folder = entry.task?.folder_id ? folders.find((f) => f.id === entry.task!.folder_id)?.name : undefined;
  const active = openKey === entry.key;
  return (
    <Pressable
      onPress={(e) => measure(e.currentTarget).then((r) => openEntry(entry, r))}
      accessibilityRole="button"
      accessibilityLabel={entry.title || 'Nova tarefa'}
      style={(state) => [styles.row, smooth, { backgroundColor: active ? c.selected : (state as { hovered?: boolean }).hovered ? c.hover : 'transparent' }]}>
      {/* A hora de início e a de fim; sem hora, é do dia todo. */}
      <View style={styles.rowTime}>
        {entry.minutes !== undefined ? (
          <>
            <Text variant="meta" color="textSecondary" style={[styles.rowClock, tabular]}>{clock(entry.minutes)}</Text>
            <Text variant="meta" color="textTertiary" style={[styles.rowClock, tabular]}>{clock(Math.min(24 * 60, entry.minutes + (entry.span ?? DEFAULT_SPAN)))}</Text>
          </>
        ) : (
          <Text variant="meta" color="textTertiary" numberOfLines={1} style={[styles.rowClock, { fontSize: 11 }]}>{entry.kind === 'deadline' ? 'prazo' : 'dia todo'}</Text>
        )}
      </View>
      <View style={[styles.rowBar, { backgroundColor: entry.done ? c.separator : entry.overdue ? c.danger : entry.minutes !== undefined ? c.text : c.border }]} />
      <View style={{ paddingTop: 3 }}>
        {entry.kind === 'deadline' ? <Icon name="flag-outline" size={11} color={entry.overdue ? 'danger' : 'textSecondary'} /> : <Ring entry={entry} />}
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text variant="row" color={entry.done ? 'textTertiary' : entry.overdue ? 'danger' : 'text'} numberOfLines={2} style={[styles.rowTitle, entry.done && { textDecorationLine: 'line-through' }]}>
          {entry.title || 'Nova tarefa'}
        </Text>
        {folder ? <Text variant="meta" color="textTertiary" numberOfLines={1} style={styles.rowMeta}>{folder}</Text> : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  panel: { width: 300, borderLeftWidth: StyleSheet.hairlineWidth, flexGrow: 0 },
  content: { paddingHorizontal: space[5], paddingTop: space[1], paddingBottom: space[6] },
  miniHead: { flexDirection: 'row', alignItems: 'center', marginBottom: space[1] },
  mini: { flexDirection: 'row', flexWrap: 'wrap' },
  miniCell: { width: `${100 / 7}%`, alignItems: 'center', paddingVertical: 1 },
  miniLetter: { fontSize: 10.5, lineHeight: 18, fontWeight: '600' },
  miniDay: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  miniNum: { fontSize: 12.5, lineHeight: 15 },
  busy: { width: 3, height: 3, borderRadius: 1.5, marginTop: 1 },
  rule: { height: StyleSheet.hairlineWidth, marginVertical: space[5] },
  dayHead: { gap: 2, marginBottom: space[3] },
  empty: { alignItems: 'center', gap: 6, paddingVertical: space[6], paddingHorizontal: space[4] },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, paddingVertical: 7, paddingHorizontal: 6, borderRadius: radius.sm, marginHorizontal: -6 },
  rowTime: { width: 48 },
  rowClock: { fontSize: 12, lineHeight: 18 },
  rowBar: { width: 2, alignSelf: 'stretch', borderRadius: 1 },
  rowTitle: { fontSize: 14, lineHeight: 18 },
  rowMeta: { fontSize: 12, lineHeight: 16 },
});
