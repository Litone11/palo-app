import { Redirect, Slot } from 'expo-router';
import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { AppFrame, Sidebar } from '@/components/Shell';
import { useAuth } from '@/lib/auth';
import { useStore } from '@/lib/store';
import { useColors } from '@/theme/theme';
import { useToast } from '@/ui';

/** Tudo o que está aqui dentro precisa de sessão; sem ela vai para o login. */
export default function AppLayout() {
  const { session, loading, demo, recovering } = useAuth();
  const c = useColors();
  if (loading) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: c.bg }}>
        <ActivityIndicator color={c.textTertiary} />
      </View>
    );
  }
  if (!session && !demo) return <Redirect href="/sign-in" />;
  if (recovering) return <Redirect href="/reset-password" />;

  // A sidebar à esquerda e o ecrã ao lado.
  return (
    <AppFrame>
      <View style={{ flex: 1, flexDirection: 'row', backgroundColor: c.bg }}>
        <Sidebar />
        <View style={{ flex: 1 }}>
          <Slot />
        </View>
      </View>
      <ErrorToast />
    </AppFrame>
  );
}

/** Um erro de rede vira uma pílula como as outras, em vez de uma faixa vermelha. */
function ErrorToast() {
  const { error, clearError } = useStore();
  const toast = useToast();
  useEffect(() => {
    if (!error) return;
    toast(error);
    clearError();
  }, [error, clearError, toast]);
  return null;
}
