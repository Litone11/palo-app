import { useState } from 'react';
import { ScrollView, StyleSheet, Text as RNText, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useCapture, useFrame } from '@/components/editing';
import { TaskSection } from '@/components/TaskList';
import { addDays, monthLong, sameDay, startOfDay } from '@/lib/dates';
import { byListOrder, when } from '@/lib/lists';
import { useStore } from '@/lib/store';
import type { Task } from '@/lib/types';
import { useColors, useStatusBarColor } from '@/theme/theme';
import { hue, layout, radius, space, tabular } from '@/theme/tokens';
import { IconButton, Text, Touchable } from '@/ui';

const letters = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D'];
const dayNames = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const HOUR = 64;
const pad = (n: number) => String(n).padStart(2, '0');
const clockOf = (m: number) => `${pad(Math.floor(m / 60) % 24)}:${pad(m % 60)}`;
const minutesOf = (iso: string) => {
  const d = new Date(iso);
  return d.getHours() * 60 + d.getMinutes();
};

/** A segunda-feira da semana de `d`. */
const monday = (d: Date) => addDays(startOfDay(d), -((d.getDay() + 6) % 7));

/**
 * O separador Calendário do telemóvel: a semana numa tira em cima, a frase
 * do dia escolhido, o que não tem hora numa lista e o que tem numa linha do
 * tempo. O que se cria aqui fica para o dia escolhido.
 */
export function WeekCalendar() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { tasks } = useStore();
  const { open } = useFrame();
  const today = startOfDay(new Date());
  useStatusBarColor(c.card);
  const [selected, setSelected] = useState(today);
  useCapture(when.on(selected));

  const week = Array.from({ length: 7 }, (_, i) => addDays(monday(selected), i));
  const dated = tasks.filter((t) => !t.deleted_at && t.when_date);
  const onDay = (d: Date) => dated.filter((t) => sameDay(new Date(t.when_date!), d));
  const items = onDay(selected).sort(byListOrder);
  const timed = items.filter((t) => t.has_when_time).sort((a, b) => a.when_date!.localeCompare(b.when_date!));
  const untimed = items.filter((t) => !t.has_when_time && !t.is_completed);
  const evening = untimed.filter((t) => t.when_bucket === 'evening').length;
  const busy = timed.reduce((s, t) => s + (t.duration ?? 30), 0);
  const ends = timed.map((t) => minutesOf(t.when_date!) + (t.duration ?? 30));
  const freeFrom = ends.length ? Math.max(...ends) : null;

  const diff = Math.round((selected.getTime() - today.getTime()) / 86400000);
  const name = diff === 0 ? 'Hoje' : diff === 1 ? 'Amanhã' : diff === -1 ? 'Ontem' : dayNames[selected.getDay()];
  const month = monthLong[selected.getMonth()];
  const n = (k: number, one: string, many: string) => `${k} ${k === 1 ? one : many}`;

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      {/* O topo é um bloco de cor própria, e a barra de estado (horas, bateria) toma a mesma cor: um só bloco até cima. */}
      <View style={[styles.head, { paddingTop: insets.top + space[3], backgroundColor: c.card, borderColor: c.border }]}>
        <View style={styles.headRow}>
          <IconButton icon="chevron-back" label="Semana anterior" onPress={() => setSelected(addDays(selected, -7))} />
          <Touchable onPress={() => setSelected(today)} accessibilityRole="button" accessibilityLabel="Ir para hoje" rounded={radius.full} style={styles.month}>
            <Text variant="headline">
              {month[0].toUpperCase() + month.slice(1)} <Text variant="headline" color="textQuaternary">{selected.getFullYear()}</Text>
            </Text>
          </Touchable>
          <IconButton icon="chevron-forward" label="Semana seguinte" onPress={() => setSelected(addDays(selected, 7))} />
        </View>
        <View style={styles.strip}>
          {week.map((d) => {
            const on = sameDay(d, selected);
            const isToday = sameDay(d, today);
            const has = onDay(d).some((t) => !t.is_completed);
            return (
              <Touchable key={d.toISOString()} onPress={() => setSelected(d)} rounded={radius.lg} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${dayNames[d.getDay()]}, ${d.getDate()}`} style={[styles.day, on && { backgroundColor: c.chip }]}>
                <Text variant="meta" color="textTertiary" style={{ fontSize: 12 }}>{letters[(d.getDay() + 6) % 7]}</Text>
                <Text variant="headline" color={on || isToday ? 'text' : 'textSecondary'} style={tabular}>{d.getDate()}</Text>
                <View style={[styles.dot, { backgroundColor: has ? (isToday ? hue.green : c.textQuaternary) : 'transparent' }]} />
              </Touchable>
            );
          })}
        </View>
      </View>

      <ScrollView contentContainerStyle={[styles.page, { paddingBottom: insets.bottom + 140 }]} keyboardShouldPersistTaps="handled">
        <RNText style={[styles.summary, { color: c.textQuaternary }]} accessibilityRole="header">
          {items.length === 0 ? (
            <>{name} está <RNText style={{ color: c.text }}>livre</RNText>.</>
          ) : (
            <>
              {name} tem{' '}
              {timed.length > 0 && <RNText style={{ color: c.text }}>{n(timed.length, 'tarefa com hora', 'tarefas com hora')}</RNText>}
              {timed.length > 0 && untimed.length > 0 && ' e '}
              {untimed.length > 0 && <RNText style={{ color: c.text }}>{timed.length > 0 ? `${untimed.length} sem hora` : n(untimed.length, 'tarefa', 'tarefas')}</RNText>}.
              {freeFrom !== null && freeFrom < 24 * 60 ? <> Livre depois das <RNText style={{ color: c.text }}>{clockOf(freeFrom)}</RNText>.</> : null}
            </>
          )}
        </RNText>
        {(busy > 0 || evening > 0) && (
          <View style={styles.stats}>
            {busy > 0 && <Text variant="meta" color="textTertiary"><Text variant="meta" style={{ fontWeight: '600' }}>{busy >= 60 ? `${Math.floor(busy / 60)}h${busy % 60 ? ` ${busy % 60}m` : ''}` : `${busy} min`}</Text> ocupadas</Text>}
            {evening > 0 && <Text variant="meta" color="textTertiary"><Text variant="meta" style={{ fontWeight: '600' }}>{evening}</Text> esta noite</Text>}
          </View>
        )}

        <TaskSection title={untimed.length ? 'Sem hora' : undefined} tasks={untimed} context="upcoming" add={when.on(selected)} />

        {timed.length > 0 && <Timeline tasks={timed} now={diff === 0 ? minutesOf(new Date().toISOString()) : null} onOpen={(id) => open(id)} />}
      </ScrollView>
    </View>
  );
}

/** As horas do dia como linhas, e cada tarefa com hora um bloco à sua altura. */
function Timeline({ tasks, now, onOpen }: { tasks: Task[]; now: number | null; onOpen: (id: string) => void }) {
  const c = useColors();
  const starts = tasks.map((t) => minutesOf(t.when_date!));
  const first = Math.min(9, Math.floor(Math.min(...starts) / 60));
  const last = Math.min(24, Math.max(17, Math.ceil(Math.max(...tasks.map((t, i) => starts[i] + (t.duration ?? 30))) / 60)));
  const hours = Array.from({ length: last - first + 1 }, (_, i) => first + i);
  const y = (m: number) => ((m - first * 60) / 60) * HOUR;

  return (
    <View>
      <View style={styles.tlHead}>
        <Text variant="headline">Linha do tempo</Text>
        <Text variant="meta" color="textQuaternary" style={tabular}>{`${pad(first)}:00 – ${pad(last)}:00`}</Text>
      </View>
      <View style={{ height: (last - first) * HOUR + 20 }}>
        {hours.map((h) => (
          <View key={h} style={[styles.hour, { top: (h - first) * HOUR }]}>
            <Text variant="meta" color="textQuaternary" style={[styles.hourLabel, tabular]}>{`${pad(h)}:00`}</Text>
            <View style={[styles.hourLine, { backgroundColor: c.rowLine }]} />
          </View>
        ))}
        {now !== null && now >= first * 60 && now <= last * 60 && (
          <View style={[styles.now, { top: y(now) + 9 }]}>
            <View style={[styles.nowDot, { backgroundColor: hue.green }]} />
            <View style={[styles.nowLine, { backgroundColor: hue.green }]} />
          </View>
        )}
        {tasks.map((t, i) => {
          const dur = t.duration ?? 30;
          return (
            <Touchable key={t.id} onPress={() => onOpen(t.id)} rounded={radius.md} accessibilityLabel={`${t.title || 'Sem título'}, às ${clockOf(starts[i])}`} style={[styles.block, { top: y(starts[i]) + 9, height: Math.max((dur / 60) * HOUR - 4, 48), backgroundColor: c.raised, opacity: t.is_completed ? 0.5 : 1 }]}>
              <View style={[styles.blockBar, { backgroundColor: t.recurrence ? hue.purple : hue.blue }]} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text variant="row" numberOfLines={1} style={[{ fontWeight: '500' }, t.is_completed && { textDecorationLine: 'line-through' }]}>{t.title || 'Sem título'}</Text>
                <Text variant="meta" color="textTertiary" numberOfLines={1} style={tabular}>{`${clockOf(starts[i])} – ${clockOf(starts[i] + dur)}`}</Text>
              </View>
            </Touchable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  head: { borderBottomLeftRadius: radius.xl + 6, borderBottomRightRadius: radius.xl + 6, borderBottomWidth: StyleSheet.hairlineWidth, paddingHorizontal: space[3], paddingBottom: space[3] },
  headRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  month: { paddingHorizontal: space[3], minHeight: 40, justifyContent: 'center' },
  strip: { flexDirection: 'row', justifyContent: 'space-between', marginTop: space[3] },
  day: { width: 44, paddingVertical: 8, alignItems: 'center', gap: 3 },
  dot: { width: 5, height: 5, borderRadius: 3 },
  page: { paddingHorizontal: layout.pageInsetPhone, paddingTop: space[6], gap: space[5] },
  summary: { fontFamily: 'Inter_500Medium', fontWeight: '500', fontSize: 26, lineHeight: 33, letterSpacing: -0.6 },
  stats: { flexDirection: 'row', gap: space[4], marginTop: -space[2] },
  tlHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: space[3] },
  hour: { position: 'absolute', left: 0, right: 0, flexDirection: 'row', alignItems: 'center', gap: space[3], height: 18 },
  hourLabel: { width: 44, fontSize: 12 },
  hourLine: { flex: 1, height: StyleSheet.hairlineWidth },
  now: { position: 'absolute', left: 50, right: 0, flexDirection: 'row', alignItems: 'center', zIndex: 2 },
  nowDot: { width: 8, height: 8, borderRadius: 4, marginTop: -3.5 },
  nowLine: { flex: 1, height: 1.5, marginTop: -3.5 },
  block: { position: 'absolute', left: 56, right: 0, flexDirection: 'row', gap: 10, paddingHorizontal: 12, paddingVertical: 8, overflow: 'hidden' },
  blockBar: { width: 3, borderRadius: 2 },
});
