import Constants from 'expo-constants';
import { router } from 'expo-router';
import { View } from 'react-native';

import { useAuth } from '@/lib/auth';
import { setListOrder, useListOrder, type ListOrder } from '@/lib/prefs';
import { supabase } from '@/lib/supabase';
import { space } from '@/theme/tokens';
import { useTheme, type Appearance } from '@/theme/theme';
import { Button, Page, SectionHeader, Segmented, Text, TitleIcon } from '@/ui';

const shortcuts: [string, string][] = [
  ['hoje · amanhã · sexta · 12/3', 'data'],
  ['15h · 9:30', 'hora'],
  ['p1 … p4', 'prioridade'],
  ['#nome', 'pasta'],
  ['todos os dias · dias úteis · todas as segundas', 'repetir'],
];

export default function Settings() {
  const { session } = useAuth();
  const { appearance, setAppearance } = useTheme();
  const listOrder = useListOrder();

  return (
    <Page title="Definições" icon={<TitleIcon name="settings-outline" />}>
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

      <SectionHeader title="Áreas e projetos" />
      <View style={{ paddingVertical: space[3], gap: space[2] }}>
        <Segmented<ListOrder>
          value={listOrder}
          onChange={setListOrder}
          options={[
            { value: 'manual', label: 'Manual' },
            { value: 'alpha', label: 'Alfabética' },
          ]}
        />
        <Text variant="meta" color="textTertiary">
          {listOrder === 'manual' ? 'Na barra lateral, arrasta as áreas e os projetos para os pores pela ordem que quiseres.' : 'Na barra lateral, as áreas e os projetos ficam por ordem alfabética.'}
        </Text>
      </View>

      <SectionHeader title="Conta" />
      <View style={{ marginTop: space[2], paddingVertical: space[3], gap: space[1] }}>
        <Text variant="row">{session?.user.email}</Text>
        <Text variant="meta" color="textTertiary">As tarefas e notas sincronizam entre todos os aparelhos com esta conta.</Text>
        <View style={{ flexDirection: 'row', gap: space[2], marginTop: space[2], marginLeft: -14 }}>
          {session && <Button title="Mudar palavra-passe" onPress={() => router.push('/reset-password')} />}
          <Button title="Terminar sessão" kind="destructive" onPress={() => supabase.auth.signOut()} />
        </View>
      </View>

      <SectionHeader title="Escrever tarefas depressa" />
      <View style={{ paddingVertical: space[2] }}>
        {shortcuts.map(([k, v]) => (
          <View key={k} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space[4], paddingVertical: 7 }}>
            <Text variant="row" style={{ flexShrink: 1 }}>{k}</Text>
            <Text variant="meta" color="textTertiary">{v}</Text>
          </View>
        ))}
      </View>

      <Text variant="meta" color="textQuaternary" style={{ marginTop: space[10] }}>PALO {Constants.expoConfig?.version}</Text>
    </Page>
  );
}
