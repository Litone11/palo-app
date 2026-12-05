import { useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { monthGrid, monthLong, sameDay, startOfDay, weekdayLetters } from '@/lib/dates';
import { tabular } from '@/theme/tokens';
import { useColors } from '@/theme/theme';
import { IconButton, Text } from '@/ui';

const smooth = Platform.OS === 'web' ? ({ transitionProperty: 'background-color', transitionDuration: '100ms' } as object) : null;
const capital = (s: string) => s[0].toUpperCase() + s.slice(1);

/**
 * Um calendário de mês desenhado à mão, igual em todas as plataformas e em
 * toda a app: no "Quando", nos prazos e no painel do calendário. O dia
 * escolhido vai a azul cheio, hoje a azul só no número. `marks` põe um ponto
 * nos dias com coisas; `month` e `onMonth` deixam quem o usa mandar no mês.
 */
export function DatePicker({
  value,
  onChange,
  marks,
  month,
  onMonth,
  dimPast = true,
}: {
  value: Date | null;
  onChange: (d: Date) => void;
  marks?: (d: Date) => boolean;
  month?: Date;
  onMonth?: (n: number) => void;
  dimPast?: boolean;
}) {
  const c = useColors();
  const base = value ?? new Date();
  const [own, setOwn] = useState({ year: base.getFullYear(), month: base.getMonth() });
  const cursor = month ? { year: month.getFullYear(), month: month.getMonth() } : own;
  const today = startOfDay(new Date());
  const days = monthGrid(cursor.year, cursor.month);
  const shift = (n: number) => {
    if (onMonth) return onMonth(n);
    const d = new Date(cursor.year, cursor.month + n, 1);
    setOwn({ year: d.getFullYear(), month: d.getMonth() });
  };

  return (
    <View>
      <View style={styles.head}>
        <Text variant="rowStrong" style={{ flex: 1 }}>
          {capital(monthLong[cursor.month])}
          <Text variant="rowStrong" color="textTertiary" style={{ fontWeight: '400' }}>{` ${cursor.year}`}</Text>
        </Text>
        <IconButton icon="chevron-back" label="Mês anterior" size={15} onPress={() => shift(-1)} />
        <IconButton icon="chevron-forward" label="Mês seguinte" size={15} onPress={() => shift(1)} />
      </View>
      <View style={styles.grid}>
        {weekdayLetters.map((l, i) => (
          <View key={`h${i}`} style={styles.letter}>
            <Text variant="small" color="textQuaternary" style={{ fontWeight: '500' }}>{l}</Text>
          </View>
        ))}
        {days.map((d) => {
          const selected = !!value && sameDay(d, value);
          const isToday = sameDay(d, today);
          const outside = d.getMonth() !== cursor.month;
          const faint = outside || (dimPast && d < today);
          const marked = !!marks?.(d);
          return (
            <Pressable
              key={d.toISOString()}
              style={styles.cell}
              onPress={() => onChange(d)}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              accessibilityLabel={`${d.getDate()} de ${monthLong[d.getMonth()]}`}>
              {({ hovered }: { pressed: boolean; hovered?: boolean }) => (
                <View style={[styles.day, smooth, selected ? { backgroundColor: c.accent } : hovered ? { backgroundColor: c.hover } : null]}>
                  <Text
                    variant="meta"
                    color={selected ? 'onAccent' : isToday ? 'accentText' : faint ? 'textQuaternary' : 'text'}
                    style={[tabular, (isToday || selected) && { fontWeight: '600' }]}>
                    {d.getDate()}
                  </Text>
                  {marked && <View style={[styles.mark, { backgroundColor: selected ? c.onAccent : faint ? c.control : c.textTertiary }]} />}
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
  letter: { width: `${100 / 7}%`, alignItems: 'center', justifyContent: 'center', height: 24 },
  cell: { width: `${100 / 7}%`, alignItems: 'center', justifyContent: 'center', height: 32 },
  day: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  mark: { position: 'absolute', bottom: 3, width: 3, height: 3, borderRadius: 1.5 },
});
