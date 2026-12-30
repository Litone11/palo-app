import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { AuthMessage, AuthPage, type AuthNote } from '@/components/AuthPage';
import { useAuth } from '@/lib/auth';
import { authMessage, supabase } from '@/lib/supabase';
import { space } from '@/theme/tokens';
import { Button, Field, useToast } from '@/ui';

/**
 * Escolher uma palavra-passe nova. Chega-se aqui pelo link do email, que já
 * traz a sessão, ou pelas Definições.
 */
export default function ResetPassword() {
  const { session, loading, endRecovery } = useAuth();
  const toast = useToast();
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<AuthNote>(null);

  if (loading) return null;
  if (!session) {
    return (
      <AuthPage title="Este link já não serve" subtitle="Os links para mudar a palavra-passe só funcionam uma vez e durante pouco tempo.">
        <Button kind="primary" title="Pedir outro link" onPress={() => router.replace({ pathname: '/sign-in', params: { mode: 'forgot' } })} style={{ minHeight: 44 }} />
      </AuthPage>
    );
  }

  const leave = () => {
    endRecovery();
    router.replace('/');
  };
  const ready = !busy && password.length >= 6 && !!again;
  const submit = async () => {
    if (!ready) return;
    if (password !== again) return setNote({ text: 'As duas palavras-passe não são iguais.', error: true });
    setBusy(true);
    setNote(null);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) return setNote({ text: authMessage(error.message), error: true });
    toast('Palavra-passe mudada');
    leave();
  };

  return (
    <AuthPage title="Palavra-passe nova" subtitle={`Para a conta ${session.user.email ?? ''}`}>
      <View style={{ gap: space[2] }}>
        <Field value={password} onChangeText={setPassword} placeholder="Palavra-passe nova (6 ou mais caracteres)" secureTextEntry autoComplete="new-password" autoFocus onSubmitEditing={submit} />
        <Field value={again} onChangeText={setAgain} placeholder="Outra vez, para confirmar" secureTextEntry autoComplete="new-password" onSubmitEditing={submit} />
      </View>
      <AuthMessage note={note} />
      <Button kind="primary" title="Guardar" onPress={submit} disabled={!ready} style={{ marginTop: space[5], minHeight: 44 }} />
      <Button title="Agora não" onPress={leave} style={{ marginTop: space[2], alignSelf: 'center' }} />
    </AuthPage>
  );
}
