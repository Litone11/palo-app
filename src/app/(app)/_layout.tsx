import { Redirect, Slot, Stack, usePathname } from 'expo-router';
import { useEffect } from 'react';
import { ActivityIndicator, Platform, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AddButton, AppFrame, Sidebar } from '@/components/Shell';
import { TabBar, tabPaths } from '@/components/TabBar';
import { useAuth } from '@/lib/auth';
import { useStore } from '@/lib/store';
import { useColors, useStatusBarRequest } from '@/theme/theme';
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
      <StatusShade />
      <ErrorToast />
    </AppFrame>
  );
}

/**
 * Na PWA do iPhone a app desenha por baixo da barra de estado (as horas e a
 * bateria), e esta faixa pinta-a: com a cor da página, ou com a que o ecrã
 * pedir (o cabeçalho do calendário). Assim o conteúdo não passa por baixo
 * das horas ao fazer scroll. O texto dessa barra é sempre branco, por isso no
 * tema claro a faixa fica escura.
 */
function StatusShade() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const asked = useStatusBarRequest();
  if (Platform.OS !== 'web' || !insets.top) return null;
  return <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, height: insets.top, zIndex: 1000, backgroundColor: c.dark ? (asked ?? c.bg) : '#1C1C1E' }} />;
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
