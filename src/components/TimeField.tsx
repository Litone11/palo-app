import { useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';

import { clock, lasting, parseClock } from '@/components/calendar/model';
import { radius, space, tabular } from '@/theme/tokens';
import { useColors } from '@/theme/theme';
import { Anchored, Field, Text } from '@/ui';

const ROW = 30;
const STEP = 15;
const smooth = Platform.OS === 'web' ? ({ transitionProperty: 'background-color', transitionDuration: '100ms' } as object) : null;

/**
 * Uma hora que se escolhe como nos calendários: carrega-se e abre uma lista
 * de quarto em quarto de hora, já na hora atual, com um campo em cima para
 * escrever ("10", "1030", "10h30"). Com `from`, é uma hora de fim: a lista
 * começa depois de `from` e diz quanto dura até lá.
 */
export function TimeField({ value, onChange, from, label }: { value: number; onChange: (minutes: number) => void; from?: number; label: string }) {
  const c = useColors();
  // Uma hora de início vai das 00:00 às 23:45; uma de fim, até à meia-noite.
  const first = from === undefined ? 0 : from + STEP;
  const last = from === undefined ? 24 * 60 - STEP : 24 * 60;
  const times = Array.from({ length: Math.max(0, (last - first) / STEP + 1) }, (_, i) => first + i * STEP);
  return (
    <Anchored
      width={from === undefined ? 132 : 172}
      trigger={(open) => (
        <Pressable
          onPress={open}
          accessibilityRole="button"
          accessibilityLabel={`${label}: ${clock(value % (24 * 60))}`}
          style={(state) => [styles.trigger, smooth, { backgroundColor: (state as { hovered?: boolean }).hovered ? c.pressed : c.well }]}>
          <Text variant="control" style={tabular}>{value >= 24 * 60 ? '24:00' : clock(value)}</Text>
        </Pressable>
      )}>
      {(close) => (
        <TimeList
          value={value}
          times={times}
          from={from}
          onPick={(m) => {
            close();
            if (m !== value) onChange(m);
          }}
        />
      )}
    </Anchored>
  );
}

function TimeList({ value, times, from, onPick }: { value: number; times: number[]; from?: number; onPick: (m: number) => void }) {
  const c = useColors();
  const [text, setText] = useState('');
  const scroller = useRef<ScrollViewInstance>(null);
  const near = Math.max(0, times.findIndex((m) => m >= value));
  const submit = () => {
    const m = parseClock(text);
    if (m === null) return;
    // Uma hora de fim antes do início não serve.
    if (from !== undefined && m <= from) return;
    onPick(m);
  };
  return (
    <View>
      <View style={styles.input}>
        <Field
          value={text}
          onChangeText={setText}
          onSubmitEditing={submit}
          placeholder={clock(value % (24 * 60))}
          autoFocus={Platform.OS === 'web'}
          maxLength={5}
          style={[styles.field, tabular]}
        />
      </View>
      <ScrollView
        ref={scroller}
        style={{ maxHeight: ROW * 7 }}
        onLayout={() => scroller.current?.scrollTo({ y: Math.max(0, near * ROW - ROW * 2), animated: false })}
        keyboardShouldPersistTaps="handled">
        {times.map((m) => {
          const active = m === value;
          return (
            <Pressable
              key={m}
              onPress={() => onPick(m)}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              style={(state) => [styles.row, smooth, { backgroundColor: active ? c.selected : (state as { hovered?: boolean }).hovered ? c.hover : 'transparent' }]}>
              <Text variant="row" style={[tabular, styles.rowText, active && { fontWeight: '600' }]}>{m >= 24 * 60 ? '24:00' : clock(m)}</Text>
              {from !== undefined && <Text variant="meta" color="textTertiary" style={tabular}>{lasting(m - from)}</Text>}
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  trigger: { height: 28, paddingHorizontal: 9, borderRadius: radius.sm, justifyContent: 'center' },
  input: { padding: space[2], paddingBottom: space[1] },
  field: { height: 30, fontSize: 14 },
  row: { height: ROW, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space[3], marginHorizontal: space[1], borderRadius: radius.sm },
  rowText: { fontSize: 14, lineHeight: 18 },
});
