import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { Outfit_500Medium } from '@expo-google-fonts/outfit/500Medium';
import { useFonts } from 'expo-font';
import { Slot } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { ReducedMotionConfig, ReduceMotion } from 'react-native-reanimated';

import { AuthProvider } from '@/lib/auth';
import { StoreProvider } from '@/lib/store';

import { C } from './look';
import { SayProvider } from './toast';

SplashScreen.preventAutoHideAsync();

/** A raiz da app de telemóvel. As contas e os dados são os mesmos do computador; só os ecrãs são outros. */
export default function PhoneRoot() {
  const [loaded, error] = useFonts({ Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Outfit_500Medium });
  // Se a fonte falhar, segue com a do sistema em vez de ficar num ecrã parado.
  const ready = loaded || !!error;
  useEffect(() => {
    if (ready) SplashScreen.hideAsync();
  }, [ready]);
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: C.bg }}>
      <ReducedMotionConfig mode={ReduceMotion.System} />
      <StatusBar style="light" />
      <AuthProvider>
        <StoreProvider>
          <SayProvider>
            <View style={{ flex: 1, backgroundColor: C.bg }}>{ready && <Slot />}</View>
          </SayProvider>
        </StoreProvider>
      </AuthProvider>
    </GestureHandlerRootView>
  );
}
