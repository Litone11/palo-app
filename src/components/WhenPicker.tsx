import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { DatePicker } from '@/components/DatePicker';
import { TimeField } from '@/components/TimeField';
import { DEFAULT_SPAN, clock, lasting } from '@/components/calendar/model';
import { addDays, formatDue, sameDay, startOfDay } from '@/lib/dates';
import { when } from '@/lib/lists';
import type { Task } from '@/lib/types';
import { radius, space, tabular } from '@/theme/tokens';
import { useColors } from '@/theme/theme';
import { Anchored, Icon, IconButton, Menu, MenuItem, Pill, Separator, Text, ToolChip, type IconName } from '@/ui';

type When = Pick<Task, 'when_date' | 'has_when_time' | 'when_bucket' | 'duration'>;

/** Ao pôr hora a uma tarefa sem hora, começa às 9:00. */
const DEFAULT_START = 9 * 60;
const DAY_END = 24 * 60;
const smooth = Platform.OS === 'web' ? ({ transitionProperty: 'background-color', transitionDuration: '100ms' } as object) : null;

const endClock = (m: number) => (m >= DAY_END ? '24:00' : clock(m));
const at = (d: Date, m: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), Math.floor(m / 60), m % 60).toISOString();

/** Como se diz o "quando" num botão: o dia e, com hora, o início e o fim. */
export function whenText(t: When): string | null {
  if (!t.when_date) return null;
  const d = new Date(t.when_date);
  if (t.when_bucket === 'evening' && sameDay(d, new Date())) return 'Esta noite';
  if (!t.has_when_time) return formatDue(t.when_date, false);
  const start = d.getHours() * 60 + d.getMinutes();
  return `${formatDue(t.when_date, false)}, ${clock(start)}–${endClock(Math.min(DAY_END, start + (t.duration ?? DEFAULT_SPAN)))}`;
}

/** O botão do "Quando" e o seletor por baixo dele: no editor e no calendário é este. */
export function WhenButton({ task, onChange }: { task: When; onChange: (patch: Partial<Task>) => void }) {
  const label = whenText(task);
  const icon: IconName = task.when_bucket === 'evening' ? 'moon-outline' : task.has_when_time ? 'time-outline' : 'calendar-outline';
  return (
    <Anchored width={300} trigger={(open) => <ToolChip icon={icon} label={label ?? 'Quando'} active={!!label} onPress={open} />}>
      {(close) => <WhenPicker value={task} onChange={onChange} onClose={close} />}
    </Anchored>
  );
}

/**
 * O seletor do "quando", o mesmo em todo o lado: três atalhos, o mês, e a
 * hora com início, fim e duração. Sem `value` (várias tarefas de uma vez)
 * não há hora, e escolher um dia fecha logo.
 */
export function WhenPicker({ value, onChange, onClose }: { value: When | null; onChange: (patch: Partial<Task>) => void; onClose: () => void }) {
  const date = value?.when_date ? new Date(value.when_date) : null;
  const today = startOfDay(new Date());
  const start = date && value?.has_when_time ? date.getHours() * 60 + date.getMinutes() : null;
  const span = Math.min(value?.duration ?? DEFAULT_SPAN, start === null ? DAY_END : DAY_END - start);
  const pick = (patch: Partial<Task>) => {
    onChange(patch);
    onClose();
  };
  // Mudar de dia guarda a hora que já tinha.
  const onDay = (d: Date): Partial<Task> => (start === null ? when.on(d) : { when_date: at(d, start), when_bucket: null, has_when_time: true });
  const evening = value?.when_bucket === 'evening';
  const quick: { icon: IconName; label: string; active: boolean; patch: Partial<Task> }[] = [
    { icon: 'star-outline', label: 'Hoje', active: !!date && !evening && sameDay(date, today), patch: onDay(today) },
    { icon: 'moon-outline', label: 'Esta noite', active: evening, patch: when.evening() },
    { icon: 'sunny-outline', label: 'Amanhã', active: !!date && sameDay(date, addDays(today, 1)), patch: onDay(addDays(today, 1)) },
  ];

  return (
    <View>
      <View style={styles.quick}>
        {quick.map((q) => (
          <Quick key={q.label} icon={q.icon} label={q.label} active={q.active} onPress={() => pick(q.patch)} />
        ))}
      </View>
      <Separator />
      <View style={styles.month}>
        <DatePicker value={date} onChange={(d) => (value ? onChange(onDay(d)) : pick(when.on(d)))} />
      </View>
      {value && date && (
        <>
          <Separator />
          <View style={styles.time}>
            <Icon name="time-outline" size={15} color="textTertiary" />
            {start === null ? (
              <>
                <Text variant="row" color="textSecondary" style={{ flex: 1 }}>Dia todo</Text>
                <Pill
                  icon="add"
                  label="Pôr hora"
                  onPress={() => onChange({ when_date: at(date, DEFAULT_START), when_bucket: null, has_when_time: true, duration: value.duration ?? DEFAULT_SPAN })}
                />
              </>
            ) : (
              <>
                {/* Mudar o início leva a tarefa inteira; o fim muda a duração. */}
                <TimeField label="Início" value={start} onChange={(m) => onChange({ when_date: at(date, m), when_bucket: null, has_when_time: true, duration: Math.min(span, DAY_END - m) })} />
                <Text variant="meta" color="textTertiary">–</Text>
                <TimeField label="Fim" value={Math.min(DAY_END, start + span)} from={start} onChange={(m) => onChange({ duration: m - start })} />
                <Text variant="meta" color="textTertiary" style={[tabular, { flex: 1 }]} numberOfLines={1}>{lasting(span)}</Text>
                <IconButton icon="close" size={14} label="Tirar hora" color="textTertiary" onPress={() => onChange({ when_date: startOfDay(date).toISOString(), has_when_time: false })} />
              </>
            )}
          </View>
        </>
      )}
      {(date || !value) && (
        <>
          <Separator />
          <Menu>
            <MenuItem icon="close-circle-outline" label="Tirar data" onPress={() => pick(when.clear())} />
          </Menu>
        </>
      )}
    </View>
  );
}

function Quick({ icon, label, active, onPress }: { icon: IconName; label: string; active: boolean; onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      style={(state) => [styles.chip, smooth, { backgroundColor: active ? c.accentSoft : (state as { hovered?: boolean }).hovered ? c.chipHover : c.chip }]}>
      <Icon name={icon} size={14} color={active ? 'accentText' : 'textSecondary'} />
      <Text variant="control" color={active ? 'accentText' : 'text'} numberOfLines={1}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  quick: { flexDirection: 'row', gap: 6, padding: space[3] },
  chip: { flex: 1, height: 30, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, borderRadius: radius.button, paddingHorizontal: 6 },
  month: { paddingHorizontal: space[3], paddingTop: space[2], paddingBottom: space[3] },
  time: { flexDirection: 'row', alignItems: 'center', gap: space[2], minHeight: 46, paddingLeft: space[4], paddingRight: space[2] },
});
