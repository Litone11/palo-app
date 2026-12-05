import { Slot } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { ReducedMotionConfig, ReduceMotion } from 'react-native-reanimated';

import { AuthProvider } from '@/lib/auth';
import { StoreProvider } from '@/lib/store';
import { ThemeProvider, useColors } from '@/theme/theme';
import { ToastProvider, useAppFonts } from '@/ui';

SplashScreen.preventAutoHideAsync().catch(() => {});

function Root() {
  const c = useColors();
  const fontsReady = useAppFonts();
  useEffect(() => {
    if (fontsReady) SplashScreen.hideAsync().catch(() => {});
  }, [fontsReady]);
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <StatusBar style={c.dark ? 'light' : 'dark'} />
      {fontsReady && (
        <ToastProvider>
          <Slot />
        </ToastProvider>
      )}
    </View>
  );
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ReducedMotionConfig mode={ReduceMotion.System} />
      <ThemeProvider>
        <AuthProvider>
          <StoreProvider>
            <Root />
          </StoreProvider>
        </AuthProvider>
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}
