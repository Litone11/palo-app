import { Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { DatePicker } from '@/components/DatePicker';
import { QuickAdd } from '@/components/tasks';
import { monthLong, sameDay, startOfDay } from '@/lib/dates';
import { when } from '@/lib/lists';
import { radius, space, tabular } from '@/theme/tokens';
import { useColors } from '@/theme/theme';
import { Icon, Text } from '@/ui';

import { Ring } from './Chip';
import { measure, useCalendar } from './context';
import { clock, DEFAULT_SPAN, useCalendarDays, type Entry } from './model';

const weekdayLong = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const smooth = Platform.OS === 'web' ? ({ transitionProperty: 'background-color', transitionDuration: '120ms' } as object) : null;

/**
 * O painel à direita do calendário: o mesmo mês pequeno do "Quando", para
 * saltar para qualquer dia, e por baixo o que o dia escolhido tem. Uma linha
 * por coisa: o visto, o nome, e à direita a hora, se tiver.
 */
export function Agenda({ month, onMonth, onPick }: { month: Date; onMonth: (n: number) => void; onPick: (d: Date) => void }) {
  const c = useColors();
  const { selected, hidden } = useCalendar();
  const dayOf = useCalendarDays(hidden);
  const today = startOfDay(new Date());
  const { allDay, timed } = dayOf(selected);
  const entries = [...allDay, ...timed];
  const open = entries.filter((e) => !e.done).length;
  const isToday = sameDay(selected, today);
  const busy = (d: Date) => {
    const day = dayOf(d);
    return day.allDay.length + day.timed.length > 0;
  };

  return (
    <ScrollView style={[styles.panel, { borderColor: c.separator }]} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <DatePicker value={selected} onChange={onPick} month={month} onMonth={onMonth} marks={busy} dimPast={false} />

      <View style={[styles.rule, { backgroundColor: c.separator }]} />

      {/* O dia escolhido: o nome à esquerda, quanto falta à direita. */}
      <View style={styles.dayHead}>
        <Text variant="headline" style={{ flex: 1 }} numberOfLines={1}>{isToday ? 'Hoje' : weekdayLong[selected.getDay()]}</Text>
        {entries.length > 0 && (
          <Text variant="small" color={open ? 'textTertiary' : 'doneText'} style={tabular}>{open ? `${open} por fazer` : 'Tudo feito'}</Text>
        )}
      </View>
      <Text variant="meta" color="textTertiary" style={styles.dayDate}>
        {`${isToday ? `${weekdayLong[selected.getDay()]}, ` : ''}${selected.getDate()} de ${monthLong[selected.getMonth()]}`}
      </Text>

      <View style={[styles.list, { borderTopColor: c.border }]}>
        {entries.length === 0 ? (
          <Text variant="meta" color="textQuaternary" style={[styles.empty, { borderBottomColor: c.rowLine }]}>Nada marcado.</Text>
        ) : (
          entries.map((e) => <AgendaRow key={e.key} entry={e} />)
        )}
        <QuickAdd key={selected.toISOString()} defaults={when.on(selected)} placeholder={isToday ? 'Nova tarefa para hoje' : `Nova tarefa para ${weekdayLong[selected.getDay()].toLowerCase()}`} />
      </View>
    </ScrollView>
  );
}

/** Uma linha da agenda: o visto, o nome numa linha só, e a hora à direita. */
function AgendaRow({ entry }: { entry: Entry }) {
  const c = useColors();
  const { openEntry, openKey } = useCalendar();
  const active = openKey === entry.key;
  const timed = entry.minutes !== undefined;
  const end = timed ? Math.min(24 * 60, entry.minutes! + (entry.span ?? DEFAULT_SPAN)) : 0;
  return (
    <View style={[styles.frame, { borderBottomColor: c.rowLine }]}>
      <Pressable
        onPress={(e) => measure(e.currentTarget).then((r) => openEntry(entry, r))}
        accessibilityRole="button"
        accessibilityLabel={entry.title || 'Nova tarefa'}
        style={(state) => [styles.row, smooth, { backgroundColor: active ? c.selected : (state as { hovered?: boolean }).hovered ? c.hover : 'transparent' }]}>
        <View style={styles.mark}>
          {entry.kind === 'deadline' ? <Icon name="flag-outline" size={12} color={entry.overdue ? 'danger' : 'textTertiary'} /> : <Ring entry={entry} />}
        </View>
        <Text
          variant="row"
          color={entry.done ? 'doneText' : entry.overdue ? 'danger' : 'text'}
          numberOfLines={1}
          style={[{ flex: 1 }, entry.done && { textDecorationLine: 'line-through' }]}>
          {entry.title || 'Nova tarefa'}
        </Text>
        {timed ? (
          <Text variant="small" color="textTertiary" style={tabular}>{`${clock(entry.minutes!)}–${end >= 24 * 60 ? '24:00' : clock(end)}`}</Text>
        ) : entry.kind === 'deadline' ? (
          <Text variant="small" color={entry.overdue ? 'danger' : 'textTertiary'}>Prazo</Text>
        ) : null}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { width: 300, borderLeftWidth: StyleSheet.hairlineWidth, flexGrow: 0 },
  content: { paddingHorizontal: space[5], paddingTop: space[1], paddingBottom: space[6] },
  rule: { height: StyleSheet.hairlineWidth, marginTop: space[4], marginBottom: space[5] },
  dayHead: { flexDirection: 'row', alignItems: 'baseline', gap: space[2] },
  dayDate: { marginTop: 2, marginBottom: space[3] },
  list: { borderTopWidth: StyleSheet.hairlineWidth },
  empty: { paddingVertical: space[3], paddingHorizontal: 4, borderBottomWidth: StyleSheet.hairlineWidth },
  frame: { paddingVertical: 2, borderBottomWidth: StyleSheet.hairlineWidth },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 30, paddingVertical: 4, paddingHorizontal: 8, marginHorizontal: -4, borderRadius: radius.button },
  mark: { width: 15, alignItems: 'center' },
});
