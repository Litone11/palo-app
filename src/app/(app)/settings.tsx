import Constants from 'expo-constants';
import { router } from 'expo-router';
import { Platform, View } from 'react-native';

import { Button, Card, Chip, Screen, Section, T, useIsWide } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { space } from '@/theme/palette';
import { useTheme, type Appearance } from '@/theme/theme';

const appearances: { value: Appearance; label: string }[] = [
  { value: 'system', label: 'Seguir o sistema' },
  { value: 'light', label: 'Claro' },
  { value: 'dark', label: 'Escuro' },
];

export default function Settings() {
  const wide = useIsWide();
  const { session } = useAuth();
  const { appearance, setAppearance } = useTheme();

  return (
    <Screen title="Definições" back={wide ? undefined : () => router.navigate('/browse')} maxWidth={720}>
      <Section title="Aparência" style={{ marginTop: space.sm }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
          {appearances.map((a) => <Chip key={a.value} label={a.label} active={appearance === a.value} onPress={() => setAppearance(a.value)} />)}
        </View>
      </Section>
      <Section title="Conta">
        <Card style={{ gap: space.md }}>
          <T variant="label" tone="textSecondary">Sessão iniciada como</T>
          <T variant="heading">{session?.user.email}</T>
          <T variant="caption" tone="textMuted">As tarefas e notas sincronizam entre todos os aparelhos com esta conta.</T>
          <Button title="Terminar sessão" kind="secondary" icon="log-out-outline" onPress={() => supabase.auth.signOut()} style={{ alignSelf: 'flex-start' }} />
        </Card>
      </Section>
      <Section title="Atalhos do quick-add">
        <Card style={{ gap: 6 }}>
          {[
            ['hoje, amanhã, sexta, 12/3', 'data'],
            ['15h, 9:30', 'hora'],
            ['p1 … p4', 'prioridade'],
            ['#nome', 'pasta'],
            ['todos os dias, dias úteis, todas as segundas', 'repetir'],
          ].map(([k, v]) => (
            <View key={k} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.md }}>
              <T variant="label" tone="textRow">{k}</T>
              <T variant="label" tone="textMuted">{v}</T>
            </View>
          ))}
        </Card>
      </Section>
      <Section title="Sobre">
        <T variant="label" tone="textMuted">PALO {Constants.expoConfig?.version} · {Platform.OS}</T>
      </Section>
    </Screen>
  );
}
