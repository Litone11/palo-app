import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { ParaCategory, folderColors, type Folder } from '@/lib/types';
import { radius } from '@/theme/tokens';
import { useColors } from '@/theme/theme';
import { Field, Icon, Text, type IconName } from '@/ui';

/**
 * O símbolo de uma área ou projeto, guardado em `icon_name`: um ícone de
 * linha ("ion:home") ou um emoji ("emoji:🏠"). Qualquer outro valor (o
 * "folder" antigo) é "sem símbolo", e aí cada sítio usa o seu de sempre.
 */
export type Glyph = { kind: 'icon'; name: IconName } | { kind: 'emoji'; text: string };

export function folderGlyph(f: Pick<Folder, 'icon_name'> | null | undefined): Glyph | null {
  const v = f?.icon_name ?? '';
  if (v.startsWith('ion:')) {
    const name = v.slice(4) as IconName;
    return name in Ionicons.glyphMap ? { kind: 'icon', name } : null;
  }
  if (v.startsWith('emoji:') && v.length > 6) return { kind: 'emoji', text: v.slice(6) };
  return null;
}

/** Os símbolos que se podem escolher: só de linha, para combinarem com o resto da app. */
const symbols: IconName[] = [
  'home-outline', 'briefcase-outline', 'school-outline', 'heart-outline', 'fitness-outline', 'barbell-outline', 'book-outline', 'library-outline',
  'code-slash-outline', 'laptop-outline', 'phone-portrait-outline', 'camera-outline', 'musical-notes-outline', 'film-outline', 'game-controller-outline', 'color-palette-outline',
  'airplane-outline', 'car-outline', 'bicycle-outline', 'map-outline', 'globe-outline', 'planet-outline', 'leaf-outline', 'flower-outline',
  'paw-outline', 'restaurant-outline', 'cafe-outline', 'cart-outline', 'bag-handle-outline', 'gift-outline', 'wallet-outline', 'cash-outline',
  'construct-outline', 'hammer-outline', 'brush-outline', 'pencil-outline', 'document-text-outline', 'folder-outline', 'archive-outline', 'calendar-outline',
  'people-outline', 'person-outline', 'chatbubbles-outline', 'mail-outline', 'rocket-outline', 'bulb-outline', 'flask-outline', 'medkit-outline',
  'star-outline', 'flag-outline', 'trophy-outline', 'sparkles-outline', 'sunny-outline', 'moon-outline', 'water-outline', 'flame-outline',
];

/** Os nomes dos tons, para o leitor de ecrã. */
export const colorNames: Record<string, string> = {
  '#5B74C4': 'Azul',
  '#3F8C94': 'Azul-petróleo',
  '#5E9478': 'Verde',
  '#B08A3E': 'Ocre',
  '#C0657A': 'Rosa',
  '#7C7F88': 'Cinzento',
};

const smooth = Platform.OS === 'web' ? ({ transitionProperty: 'background-color, border-color', transitionDuration: '150ms' } as object) : null;
type Hover = { pressed: boolean; hovered?: boolean };

/**
 * O símbolo de uma pasta, se tiver; senão `fallback`. Os ícones vêm na cor
 * dada (a da área, numa área); os emojis vêm com as cores deles.
 */
export function FolderGlyph({ folder, size, color, fallback = null }: { folder: Folder; size: number; color: string; fallback?: React.ReactNode }) {
  const g = folderGlyph(folder);
  if (!g) return <>{fallback}</>;
  if (g.kind === 'icon') return <Ionicons name={g.name} size={size} color={color} />;
  return <Text style={{ fontSize: size * 0.95, lineHeight: size * 1.15, textAlign: 'center' }}>{g.text}</Text>;
}

/**
 * Os tons das pastas, para escolher um. Com `neutral`, o primeiro é "sem cor"
 * (a predefinida, neutra), para as secções.
 */
export function Swatches({ value, onChange, neutral }: { value: string | null; onChange: (color: string | null) => void; neutral?: boolean }) {
  const c = useColors();
  const options: (string | null)[] = neutral ? [null, ...folderColors] : folderColors;
  return (
    <View style={styles.swatches}>
      {options.map((color) => {
        const on = color === null ? !value : color.toLowerCase() === value?.toLowerCase();
        const fill = color ?? c.control;
        return (
          <Pressable
            key={color ?? 'none'}
            onPress={() => onChange(color)}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            accessibilityLabel={color ? colorNames[color] ?? color : 'Predefinida'}
            style={(state) => [styles.swatch, smooth, { borderColor: on ? fill : (state as Hover).hovered ? c.borderHover : 'transparent' }]}>
            <View style={[styles.swatchFill, { backgroundColor: fill }]}>
              {on && <Icon name="checkmark" size={13} color="onAccent" />}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

/**
 * Mudar o aspeto de uma área ou projeto: na área, a cor (a do calendário) e o
 * símbolo; no projeto, só o símbolo. Um ícone de linha da grelha ou um emoji
 * escrito à mão; "Sem símbolo" volta ao de sempre.
 */
export function FolderLook({ folder, onChange, onDone }: { folder: Folder; onChange: (patch: Partial<Folder>) => void; onDone: () => void }) {
  const c = useColors();
  const isArea = folder.category === ParaCategory.Areas;
  const current = folderGlyph(folder);
  const [emoji, setEmoji] = useState(current?.kind === 'emoji' ? current.text : '');
  const tint = isArea ? folder.color_hex || c.accentText : c.textSecondary;
  const pick = (icon_name: string) => {
    onChange({ icon_name });
    onDone();
  };
  return (
    <View style={styles.look}>
      {isArea && (
        <>
          <Text variant="label" color="textQuaternary" style={styles.head}>Cor da área</Text>
          <Swatches value={folder.color_hex} onChange={(color_hex) => color_hex && onChange({ color_hex })} />
        </>
      )}
      <Text variant="label" color="textQuaternary" style={[styles.head, isArea && { marginTop: 10 }]}>Símbolo</Text>
      <View style={styles.grid}>
        {symbols.map((name) => {
          const on = current?.kind === 'icon' && current.name === name;
          return (
            <Pressable
              key={name}
              onPress={() => pick(`ion:${name}`)}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              accessibilityLabel={name.replace(/-outline$/, '')}
              style={(state) => [styles.cell, smooth, on ? { backgroundColor: c.chipOn } : ((state as Hover).hovered || state.pressed) && { backgroundColor: c.hover }]}>
              <Ionicons name={name} size={17} color={on ? c.chipOnText : tint} />
            </Pressable>
          );
        })}
      </View>
      <View style={[styles.emojiRow, { borderTopColor: c.separator }]}>
        <Field
          bare
          value={emoji}
          onChangeText={(v) => setEmoji(v)}
          placeholder="Ou escreve um emoji"
          onSubmitEditing={() => emoji.trim() && pick(`emoji:${[...emoji.trim()].slice(0, 2).join('')}`)}
          style={{ flex: 1 }}
        />
        {emoji.trim() ? (
          <Pressable onPress={() => pick(`emoji:${[...emoji.trim()].slice(0, 2).join('')}`)} accessibilityRole="button" style={(state) => [styles.textButton, smooth, ((state as Hover).hovered || state.pressed) && { backgroundColor: c.hover }]}>
            <Text variant="control" color="accentText">Usar</Text>
          </Pressable>
        ) : current ? (
          <Pressable onPress={() => pick('folder')} accessibilityRole="button" style={(state) => [styles.textButton, smooth, ((state as Hover).hovered || state.pressed) && { backgroundColor: c.hover }]}>
            <Text variant="control" color="textTertiary">Sem símbolo</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  look: { padding: 6 },
  head: { paddingHorizontal: 6, paddingTop: 4, paddingBottom: 8 },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, paddingHorizontal: 2, paddingBottom: 2 },
  swatch: { width: 34, height: 34, borderRadius: 17, borderWidth: 2, padding: 3 },
  swatchFill: { flex: 1, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 2 },
  cell: { width: 32, height: 32, borderRadius: radius.xs, alignItems: 'center', justifyContent: 'center' },
  emojiRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8, paddingTop: 8, paddingHorizontal: 6, borderTopWidth: StyleSheet.hairlineWidth, minHeight: 36 },
  textButton: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: radius.xs },
});
