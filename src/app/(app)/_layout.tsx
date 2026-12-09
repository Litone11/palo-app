import { Redirect, Slot, Stack, usePathname } from 'expo-router';
import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { AddButton, AppFrame, Sidebar } from '@/components/Shell';
import { TabBar, tabPaths } from '@/components/TabBar';
import { useAuth } from '@/lib/auth';
import { useStore } from '@/lib/store';
import { useColors } from '@/theme/theme';
import { useIsWide, useToast } from '@/ui';

// Ecrãs onde o + não cria uma tarefa (ou não faz sentido).
// Na Entrada, no Hoje e nas pastas adiciona-se na própria lista ("Adicionar tarefa"), sem o +.
const noAdd = ['/logbook', '/notes', '/note/', '/archive', '/trash', '/settings', '/review', '/inbox', '/today', '/folder/', '/upcoming'];

/** Tudo o que está aqui dentro precisa de sessão; sem ela vai para o login. */
export default function AppLayout() {
  const { session, loading, demo } = useAuth();
  const c = useColors();
  const wide = useIsWide();
  const path = usePathname();
  if (loading) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: c.bg }}>
        <ActivityIndicator color={c.textTertiary} />
      </View>
    );
  }
  if (!session && !demo) return <Redirect href="/sign-in" />;

  // Largo: sidebar e o ecrã ao lado. Estreito: uma pilha nativa, com o gesto
  // de voltar, e a barra dos separadores a flutuar por cima.
  return (
    <AppFrame>
      {wide ? (
        <View style={{ flex: 1, flexDirection: 'row', backgroundColor: c.bg }}>
          <Sidebar />
          <View style={{ flex: 1 }}>
            <Slot />
          </View>
        </View>
      ) : (
        <View style={{ flex: 1, backgroundColor: c.bg }}>
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg } }} />
          {/* Nos quatro separadores, a barra de baixo (com o + verde); nos outros ecrãs, o + de sempre, onde faz sentido. */}
          {tabPaths.includes(path) ? <TabBar /> : !noAdd.some((p) => path.startsWith(p)) && <AddButton />}
        </View>
      )}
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
