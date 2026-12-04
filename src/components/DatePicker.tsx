import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { monthGrid, monthLong, sameDay, startOfDay, weekdayLetters } from '@/lib/dates';
import { tabular } from '@/theme/tokens';
import { useColors } from '@/theme/theme';
import { IconButton, Text } from '@/ui';

/**
 * Um calendário de mês desenhado à mão, igual em todas as plataformas — os
 * seletores nativos são diferentes em cada uma e o do browser nem existe em
 * todas.
 */
export function DatePicker({ value, onChange }: { value: Date | null; onChange: (d: Date) => void }) {
  const c = useColors();
  const base = value ?? new Date();
  const [cursor, setCursor] = useState({ year: base.getFullYear(), month: base.getMonth() });
  const today = startOfDay(new Date());
  const days = monthGrid(cursor.year, cursor.month);
  const shift = (n: number) => {
    const d = new Date(cursor.year, cursor.month + n, 1);
    setCursor({ year: d.getFullYear(), month: d.getMonth() });
  };

  return (
    <View>
      <View style={styles.head}>
        <Text variant="rowStrong" style={{ flex: 1, textTransform: 'capitalize' }}>
          {monthLong[cursor.month]} {cursor.year}
        </Text>
        <IconButton icon="chevron-back" label="Mês anterior" size={16} onPress={() => shift(-1)} />
        <IconButton icon="chevron-forward" label="Mês seguinte" size={16} onPress={() => shift(1)} />
      </View>
      <View style={styles.grid}>
        {weekdayLetters.map((l, i) => (
          <View key={`h${i}`} style={styles.cell}>
            <Text variant="meta" color="textTertiary" style={{ fontSize: 11 }}>{l}</Text>
          </View>
        ))}
        {days.map((d) => {
          const selected = !!value && sameDay(d, value);
          const isToday = sameDay(d, today);
          const outside = d.getMonth() !== cursor.month;
          const past = d < today;
          return (
            <Pressable key={d.toISOString()} style={styles.cell} onPress={() => onChange(d)} accessibilityLabel={d.toDateString()}>
              {({ hovered }: { pressed: boolean; hovered?: boolean }) => (
                <View style={[styles.day, selected ? { backgroundColor: c.accent } : hovered ? { backgroundColor: c.hover } : null]}>
                  <Text
                    variant="meta"
                    color={selected ? 'onAccent' : isToday ? 'accentText' : outside || past ? 'textQuaternary' : 'text'}
                    style={[tabular, (isToday || selected) && { fontWeight: '600' }]}>
                    {d.getDate()}
                  </Text>
                </View>
              )}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', marginBottom: 4, paddingLeft: 6 },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: `${100 / 7}%`, alignItems: 'center', justifyContent: 'center', height: 32 },
  day: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
});
