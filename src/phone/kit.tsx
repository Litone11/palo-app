import { useEffect, useState } from 'react';
import { Keyboard, Pressable, Text as RNText, StyleSheet, TextInput, View, type PressableProps, type StyleProp, type TextInputInstance, type TextInputProps, type TextProps, type TextStyle, type ViewStyle } from 'react-native';
import Animated, { Keyframe } from 'react-native-reanimated';

import type { Mark } from '@/lib/quickAdd';

import { Glyph, Paw, type GlyphName } from './Glyphs';
import { C, font, web } from './look';

/** O texto cresce com o tamanho escolhido no telemóvel, até onde os cartões aguentam. */
const MAX_SCALE = 1.3;

type WordsProps = TextProps & { size?: number; line?: number; weight?: keyof typeof font; color?: string; style?: StyleProp<TextStyle> };

export function Words({ size = 15, line, weight = 'regular', color = C.ink, style, ...rest }: WordsProps) {
  return <RNText maxFontSizeMultiplier={MAX_SCALE} {...rest} style={[{ fontFamily: font[weight], fontSize: size, lineHeight: line ?? Math.round(size * 1.33), color }, style]} />;
}

/** Um botão que esbate enquanto se carrega. */
export function Press({ style, ...rest }: Omit<PressableProps, 'style'> & { style?: StyleProp<ViewStyle> }) {
  return <Pressable accessibilityRole="button" {...rest} style={({ pressed }) => [style, pressed && { opacity: 0.6 }, rest.disabled && { opacity: 0.45 }]} />;
}

/** Um ícone com os 44 pontos que um dedo precisa. */
export function IconPress({ name, label, onPress, size = 20, color, filled }: { name: GlyphName; label: string; onPress: () => void; size?: number; color?: string; filled?: boolean }) {
  return (
    <Press onPress={onPress} accessibilityLabel={label} style={[styles.icon, filled && { backgroundColor: C.card }]}>
      <Glyph name={name} size={size} color={color} />
    </Press>
  );
}

export function RoundPress({ name, label, onPress }: { name: GlyphName; label: string; onPress: () => void }) {
  return (
    <Press onPress={onPress} accessibilityLabel={label} style={styles.icon}>
      <View style={styles.round}>
        <Glyph name={name} size={19} color={C.on} weight={2.5} />
      </View>
    </Press>
  );
}

/** A pata a carimbar o visto. */
export const stamp = new Keyframe({ 0: { opacity: 0, transform: [{ scale: 1.9 }] }, 60: { opacity: 1, transform: [{ scale: 0.92 }] }, 100: { opacity: 1, transform: [{ scale: 1 }] } }).duration(300);

/** O quadrado de concluir. `small` é o das subtarefas. */
export function Tick({ on, ring, label, onPress, small, style }: { on: boolean; ring: string; label: string; onPress: () => void; small?: boolean; style?: StyleProp<ViewStyle> }) {
  return (
    <Press onPress={onPress} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={label} style={[styles.tick, style]}>
      <TickBox on={on} ring={ring} small={small} />
    </Press>
  );
}

export function TickBox({ on, ring, small }: { on?: boolean; ring: string; small?: boolean }) {
  const box = small ? { width: 18, height: 18, borderRadius: 6 } : { width: 24, height: 24, borderRadius: 8 };
  if (!on) return <View style={[box, { borderWidth: 2, borderColor: ring }]} />;
  return (
    <View style={box}>
      <Animated.View entering={stamp} style={[box, styles.done]}>
        <Paw size={small ? 12 : 16} color={C.on} />
      </Animated.View>
    </View>
  );
}

type GrowingProps = Omit<TextInputProps, 'style' | 'multiline' | 'onSubmitEditing'> & {
  ref?: React.Ref<TextInputInstance>;
  value: string;
  textStyle: TextStyle;
  minHeight: number;
  color?: string;
  /** Os pedaços a realçar, com a cor de cada um. */
  marks?: (Mark & { color: string })[];
  /** Com isto, Enter não muda de linha: faz isto, e o teclado fica. */
  onEnter?: () => void;
  /** Com `onEnter`, o que se cola com várias linhas chega inteiro, em vez de ficar numa só. */
  keepLines?: boolean;
  style?: StyleProp<ViewStyle>;
};

/**
 * Um campo que cresce com o texto. Por baixo está o mesmo texto, invisível: é
 * ele que dá a altura e pinta o realce, e assim o campo é sempre só um campo.
 */
export function GrowingInput({ value, textStyle, minHeight, color = C.ink, marks = [], onEnter, keepLines, style, onChangeText, onKeyPress, ...rest }: GrowingProps) {
  const parts: { text: string; color?: string }[] = [];
  let at = 0;
  for (const m of marks) {
    parts.push({ text: value.slice(at, m.start) }, { text: value.slice(m.start, m.end), color: m.color });
    at = m.end;
  }
  // A última linha vazia também conta para a altura.
  parts.push({ text: `${value.slice(at)}\u200B` });
  return (
    <View style={[{ minHeight }, style]}>
      <RNText maxFontSizeMultiplier={MAX_SCALE} aria-hidden importantForAccessibility="no" accessibilityElementsHidden style={[textStyle, styles.under]}>
        {parts.map((p, i) => (p.color ? <RNText key={i} style={{ backgroundColor: p.color }}>{p.text}</RNText> : p.text))}
      </RNText>
      <TextInput
        {...rest}
        value={value}
        multiline
        scrollEnabled={false}
        maxFontSizeMultiplier={MAX_SCALE}
        placeholderTextColor={C.sec}
        keyboardAppearance="dark"
        selectionColor={C.acc}
        cursorColor={C.acc}
        submitBehavior={onEnter ? 'submit' : 'newline'}
        onSubmitEditing={onEnter}
        onKeyPress={(e) => {
          onKeyPress?.(e);
          // No browser, Enter num campo de várias linhas mudava de linha.
          if (!web || !onEnter || e.nativeEvent.key !== 'Enter') return;
          e.preventDefault();
          onEnter();
        }}
        onChangeText={(t) => onChangeText?.(onEnter && !keepLines ? t.replace(/\n/g, ' ') : t)}
        style={[textStyle, styles.over, { color }]}
      />
    </View>
  );
}

/** O teclado está à vista? */
export function useKeyboardUp() {
  const [up, setUp] = useState(() => Keyboard.isVisible());
  useEffect(() => {
    const shown = Keyboard.addListener('keyboardDidShow', () => setUp(true));
    const hidden = Keyboard.addListener('keyboardDidHide', () => setUp(false));
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, []);
  return up;
}

/** No browser, tocar num botão tirava o cursor do texto. No telemóvel já não tira. */
export const holdFocus = web
  ? ({
      onMouseDown: (e: { target: { tagName: string }; preventDefault: () => void }) => {
        if (!/INPUT|TEXTAREA/.test(e.target.tagName)) e.preventDefault();
      },
    } as object)
  : null;

/** Um campo dos ecrãs da conta. */
export function LineInput(props: TextInputProps) {
  const [focused, setFocused] = useState(false);
  return (
    <TextInput
      maxFontSizeMultiplier={MAX_SCALE}
      placeholderTextColor={C.sec}
      keyboardAppearance="dark"
      selectionColor={C.acc}
      cursorColor={C.acc}
      {...props}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={[styles.line, focused && { borderColor: C.acc }]}
    />
  );
}

/** O botão principal de um ecrã. */
export function BigPress({ title, onPress, disabled, quiet, glyph }: { title: string; onPress: () => void; disabled?: boolean; quiet?: boolean; glyph?: React.ReactNode }) {
  return (
    <Press onPress={onPress} disabled={disabled} style={[styles.big, { backgroundColor: quiet ? C.card : C.acc }]}>
      {glyph}
      <Words size={16} weight="bold" color={quiet ? C.ink : C.on}>{title}</Words>
    </Press>
  );
}

const styles = StyleSheet.create({
  icon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  round: { width: 32, height: 32, borderRadius: 16, backgroundColor: C.acc, alignItems: 'center', justifyContent: 'center' },
  tick: { width: 48, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  done: { backgroundColor: C.acc, alignItems: 'center', justifyContent: 'center' },
  under: { color: 'transparent', includeFontPadding: false },
  over: {
    position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, margin: 0, padding: 0, paddingTop: 0, paddingBottom: 0,
    textAlignVertical: 'top', includeFontPadding: false,
    ...(web ? ({ outlineStyle: 'none', resize: 'none', overflow: 'hidden' } as object) : null),
  },
  line: {
    height: 56, borderRadius: 18, paddingHorizontal: 18, backgroundColor: C.card, borderWidth: 1.5, borderColor: C.card,
    color: C.ink, fontFamily: font.regular, fontSize: 16, ...(web ? ({ outlineStyle: 'none' } as object) : null),
  },
  big: { minHeight: 56, borderRadius: 28, paddingHorizontal: 24, flexDirection: 'row', gap: 10, alignItems: 'center', justifyContent: 'center' },
});
