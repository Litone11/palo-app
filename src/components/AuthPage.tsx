import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, View } from 'react-native';

import { radius, space } from '@/theme/tokens';
import { useColors } from '@/theme/theme';
import { Text } from '@/ui';

export type AuthNote = { text: string; error: boolean } | null;

/** A moldura dos ecrãs da conta: o logótipo, o título e uma coluna estreita ao meio. */
export function AuthPage({ title, subtitle, children }: { title: string; subtitle: string; children?: ReactNode }) {
  const c = useColors();
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[styles.page, { backgroundColor: c.bg }]}>
      <View style={styles.column}>
        <Image source={require('../../assets/images/icon.png')} style={styles.logo} />
        <Text variant="largeTitle" style={{ textAlign: 'center' }}>{title}</Text>
        <Text variant="row" color="textSecondary" style={{ textAlign: 'center', marginTop: space[2], marginBottom: space[8] }}>{subtitle}</Text>
        {children}
      </View>
    </KeyboardAvoidingView>
  );
}

export function AuthMessage({ note }: { note: AuthNote }) {
  if (!note) return null;
  return (
    <Text variant="meta" color={note.error ? 'danger' : 'success'} accessibilityLiveRegion="polite" style={{ marginTop: space[3], textAlign: 'center' }}>{note.text}</Text>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space[5] },
  column: { width: '100%', maxWidth: 340 },
  logo: { width: 72, height: 72, borderRadius: radius.xl, alignSelf: 'center', marginBottom: space[6] },
});
