import Constants from 'expo-constants';
import { router } from 'expo-router';
import { Platform, View } from 'react-native';

import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { space } from '@/theme/tokens';
import { useColors, useTheme, type Appearance } from '@/theme/theme';
import { Button, Page, SectionHeader, Segmented, Text, TitleIcon, useIsWide } from '@/ui';

const shortcuts: [string, string][] = [
  ['hoje · amanhã · sexta · 12/3', 'data'],
  ['15h · 9:30', 'hora'],
  ['p1 … p4', 'prioridade'],
  ['#nome', 'pasta'],
  ['todos os dias · dias úteis · todas as segundas', 'repetir'],
];

export default function Settings() {
  const c = useColors();
  const wide = useIsWide();
  const { session } = useAuth();
  const { appearance, setAppearance } = useTheme();

  return (
    <Page title="Definições" icon={<TitleIcon name="settings" tint={c.textSecondary} />} back={wide ? undefined : { label: 'Pastas', onPress: () => router.navigate('/browse') }}>
      <SectionHeader title="Aparência" style={{ marginTop: 0 }} />
      <View style={{ paddingVertical: space[3] }}>
        <Segmented<Appearance>
          value={appearance}
          onChange={setAppearance}
          options={[
            { value: 'system', label: 'Sistema' },
            { value: 'light', label: 'Claro' },
            { value: 'dark', label: 'Escuro' },
          ]}
        />
      </View>

      <SectionHeader title="Conta" />
      <View style={{ paddingVertical: space[3], gap: space[1] }}>
        <Text variant="row">{session?.user.email}</Text>
        <Text variant="meta" color="textTertiary">As tarefas e notas sincronizam entre todos os aparelhos com esta conta.</Text>
        <Button title="Terminar sessão" kind="destructive" onPress={() => supabase.auth.signOut()} style={{ alignSelf: 'flex-start', marginTop: space[2], marginLeft: -14 }} />
      </View>

      <SectionHeader title="Escrever tarefas depressa" />
      <View style={{ paddingVertical: space[2] }}>
        {shortcuts.map(([k, v]) => (
          <View key={k} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space[4], paddingVertical: 7 }}>
            <Text variant="row">{k}</Text>
            <Text variant="meta" color="textTertiary">{v}</Text>
          </View>
        ))}
      </View>

      <Text variant="meta" color="textQuaternary" style={{ marginTop: space[10] }}>PALO {Constants.expoConfig?.version} · {Platform.OS}</Text>
    </Page>
  );
}
