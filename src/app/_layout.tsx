import { Slot } from 'expo-router';
import { View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { ReducedMotionConfig, ReduceMotion } from 'react-native-reanimated';

import { AuthProvider } from '@/lib/auth';
import { StoreProvider } from '@/lib/store';
import { ThemeProvider, useColors } from '@/theme/theme';
import { ToastProvider, useAppFonts } from '@/ui';

function Root() {
  const c = useColors();
  const fontsReady = useAppFonts();
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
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
