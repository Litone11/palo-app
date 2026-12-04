import { Redirect, Slot } from 'expo-router';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { Shell } from '@/components/Shell';
import { T } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { useStore } from '@/lib/store';
import { useColors } from '@/theme/theme';

/** Tudo o que está aqui dentro precisa de sessão; sem ela vai para o login. */
export default function AppLayout() {
  const { session, loading } = useAuth();
  const c = useColors();
  if (loading) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: c.bg }}>
        <ActivityIndicator color={c.accent} />
      </View>
    );
  }
  if (!session) return <Redirect href="/sign-in" />;
  return (
    <Shell>
      <Slot />
      <ErrorBanner />
    </Shell>
  );
}

function ErrorBanner() {
  const { error, clearError } = useStore();
  const c = useColors();
  if (!error) return null;
  return (
    <Pressable onPress={clearError} style={{ position: 'absolute', top: 16, left: 16, right: 16, alignItems: 'center' }}>
      <View style={{ backgroundColor: c.overdue, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 10, maxWidth: 520 }}>
        <T variant="label" tone="onAccent">{error} — toca para fechar</T>
      </View>
    </Pressable>
  );
}
