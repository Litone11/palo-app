import { Redirect, router, Stack, usePathname } from 'expo-router';
import { useEffect, useEffectEvent } from 'react';
import { ActivityIndicator, BackHandler, View } from 'react-native';

import { useAuth } from '@/lib/auth';
import { useStore } from '@/lib/store';

import { TaskCard } from './Card';
import { CardProvider, useCard } from './cardState';
import { C } from './look';
import { isTab, NavBar } from './NavBar';
import { SheetHost, SheetProvider, useSheetOpen } from './Sheet';
import { NoteHost, useSay } from './toast';

/** Uma ligação direta a uma nota ou a um projeto abre com os ecrãs da barra por baixo, para se poder voltar. */
export const unstable_settings = { anchor: '(tabs)' };

/** Tudo o que está aqui dentro precisa de sessão; sem ela vai para o login. */
export default function PhoneLayout() {
  const { session, loading, demo, recovering } = useAuth();
  if (loading) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: C.bg }}>
        <ActivityIndicator color={C.sec} />
      </View>
    );
  }
  if (!session && !demo) return <Redirect href="/sign-in" />;
  if (recovering) return <Redirect href="/reset-password" />;
  return (
    <CardProvider>
      <SheetProvider>
        <Frame />
      </SheetProvider>
    </CardProvider>
  );
}

function Frame() {
  const { open } = useCard();
  const sheet = useSheetOpen();
  const { error, clearError } = useStore();
  const say = useSay();
  const path = usePathname();

  useEffect(() => {
    if (!error) return;
    say(error);
    clearError();
  }, [error, clearError, say]);

  // O botão de voltar do Android: primeiro o ecrã de onde se veio, depois o Hoje, e daí para fora da app.
  const onBack = useEffectEvent(() => {
    if (path === '/today' || !isTab(path)) return false;
    router.navigate('/today');
    return true;
  });
  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => onBack());
    return () => back.remove();
  }, []);

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.bg } }} />
      {!open && <NavBar />}
      <TaskCard />
      <SheetHost />
      <NoteHost up={!!open || sheet} />
    </View>
  );
}
