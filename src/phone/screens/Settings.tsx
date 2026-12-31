import { router } from 'expo-router';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';

import { usePlace } from '../cardState';
import { goBack } from '../Header';
import { BigPress, IconPress, Words } from '../kit';
import { C } from '../look';

const where = {};
const shows = () => false;

export default function Settings() {
  const { session } = useAuth();
  const insets = useSafeAreaInsets();
  usePlace(where, shows);
  return (
    <View style={{ flex: 1, paddingTop: insets.top || 12 }}>
      <View style={{ height: 60, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 4 }}>
        <IconPress name="back" label="Voltar" size={24} onPress={() => goBack('/today')} />
        <Words accessibilityRole="header" weight="display" size={24} line={30}>Definições</Words>
      </View>
      <View style={{ paddingHorizontal: 24, paddingTop: 12, gap: 6 }}>
        <Words weight="medium" size={16}>{session?.user.email ?? 'Dados de exemplo'}</Words>
        <Words size={14} line={20} color={C.sec}>As tarefas e as notas são as mesmas em todos os aparelhos com esta conta.</Words>
      </View>
      {session && (
        <View style={{ paddingHorizontal: 16, paddingTop: 24, gap: 8 }}>
          <BigPress quiet title="Mudar a palavra-passe" onPress={() => router.navigate('/reset-password')} />
          <BigPress quiet title="Terminar sessão" onPress={() => supabase.auth.signOut()} />
        </View>
      )}
    </View>
  );
}
