import { Slot } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState, type ReactNode } from 'react';
import { Platform, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { ReducedMotionConfig, ReduceMotion } from 'react-native-reanimated';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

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

/**
 * Na web o Expo Router dá sempre margens seguras a zero. Na PWA do iPhone a app
 * desenha por baixo das horas e da bateria, por isso a margem de cima vem do
 * próprio iOS (env(safe-area-inset-top)); no Safari e no computador é zero.
 * A de baixo fica a zero, como sempre esteve na web.
 */
function WebSafeArea({ children }: { children: ReactNode }) {
  const [top, setTop] = useState(0);
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const probe = document.createElement('div');
    probe.style.cssText = 'position:fixed;top:0;left:0;width:0;height:0;visibility:hidden;pointer-events:none;padding-top:env(safe-area-inset-top)';
    document.body.appendChild(probe);
    const read = () => setTop(parseFloat(getComputedStyle(probe).paddingTop) || 0);
    read();
    window.addEventListener('resize', read);
    return () => {
      window.removeEventListener('resize', read);
      probe.remove();
    };
  }, []);
  if (Platform.OS !== 'web') return children;
  return <SafeAreaInsetsContext.Provider value={{ top, bottom: 0, left: 0, right: 0 }}>{children}</SafeAreaInsetsContext.Provider>;
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ReducedMotionConfig mode={ReduceMotion.System} />
      <WebSafeArea>
        <ThemeProvider>
          <AuthProvider>
            <StoreProvider>
              <Root />
            </StoreProvider>
          </AuthProvider>
        </ThemeProvider>
      </WebSafeArea>
    </GestureHandlerRootView>
  );
}
