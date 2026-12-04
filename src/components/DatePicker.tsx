import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { monthGrid, monthLong, sameDay, startOfDay, weekdayLetters } from '@/lib/dates';
import { useColors } from '@/theme/theme';

import { T } from './ui';

/**
 * Um calendário de mês desenhado à mão. Os seletores nativos de data são
 * diferentes em cada plataforma e o do browser nem existe em todas; este é
 * igual no iPhone, no Mac, no Windows e na web.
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
        <T variant="heading" style={{ flex: 1, textTransform: 'capitalize' }}>
          {monthLong[cursor.month]} {cursor.year}
        </T>
        <Pressable onPress={() => shift(-1)} hitSlop={8} style={styles.nav} accessibilityLabel="Mês anterior">
          <Ionicons name="chevron-back" size={18} color={c.textSecondary} />
        </Pressable>
        <Pressable onPress={() => shift(1)} hitSlop={8} style={styles.nav} accessibilityLabel="Mês seguinte">
          <Ionicons name="chevron-forward" size={18} color={c.textSecondary} />
        </Pressable>
      </View>
      <View style={styles.grid}>
        {weekdayLetters.map((l, i) => (
          <View key={`h${i}`} style={styles.cell}>
            <T variant="caption" tone="textFaint">{l}</T>
          </View>
        ))}
        {days.map((d) => {
          const selected = value && sameDay(d, value);
          const isToday = sameDay(d, today);
          const outside = d.getMonth() !== cursor.month;
          return (
            <Pressable key={d.toISOString()} style={styles.cell} onPress={() => onChange(d)}>
              <View style={[styles.day, selected && { backgroundColor: c.accent }, !selected && isToday && { borderWidth: 1, borderColor: c.accent }]}>
                <Text style={{ fontSize: 13, color: selected ? c.onAccent : outside ? c.textGhost : isToday ? c.accentText : c.textRow, fontWeight: isToday || selected ? '600' : '400' }}>
                  {d.getDate()}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  nav: { padding: 4 },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: `${100 / 7}%`, alignItems: 'center', justifyContent: 'center', height: 34 },
  day: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
});
