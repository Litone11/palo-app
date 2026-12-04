import { Image } from 'expo-image';
import { Redirect } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, View } from 'react-native';

import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { radius, space } from '@/theme/tokens';
import { useColors } from '@/theme/theme';
import { Button, Field, Text } from '@/ui';

/**
 * Entrar ou criar conta. A conta é o que junta os dados do iPhone, do Mac,
 * do Windows e do browser.
 */
export default function SignIn() {
  const c = useColors();
  const { session } = useAuth();
  const [mode, setMode] = useState<'signIn' | 'signUp'>('signIn');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);

  if (session) return <Redirect href="/" />;

  const submit = async () => {
    if (busy || !email || password.length < 6) return;
    setBusy(true);
    setMessage(null);
    const credentials = { email: email.trim(), password };
    const { data, error } =
      mode === 'signIn'
        ? await supabase.auth.signInWithPassword(credentials)
        : await supabase.auth.signUp({
            ...credentials,
            // O link do email volta para onde a conta foi criada; sem isto ia
            // para o Site URL do Supabase, que por omissão é localhost:3000.
            options: Platform.OS === 'web' && typeof window !== 'undefined' ? { emailRedirectTo: window.location.origin } : undefined,
          });
    setBusy(false);
    if (error) setMessage({ text: translate(error.message), error: true });
    else if (mode === 'signUp' && !data.session)
      setMessage({ text: 'Conta criada. Confirma o email que te enviámos e volta para entrar.', error: false });
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[styles.page, { backgroundColor: c.bg }]}>
      <View style={styles.column}>
        <Image source={require('../../assets/images/icon.png')} style={styles.logo} />
        <Text variant="largeTitle" style={{ textAlign: 'center' }}>{mode === 'signIn' ? 'Bem-vindo de volta' : 'Criar conta'}</Text>
        <Text variant="row" color="textSecondary" style={{ textAlign: 'center', marginTop: space[2], marginBottom: space[8] }}>
          Tarefas e notas, arrumadas por projetos, áreas e recursos.
        </Text>
        <View style={{ gap: space[2] }}>
          <Field value={email} onChangeText={setEmail} placeholder="Email" autoCapitalize="none" autoComplete="email" keyboardType="email-address" inputMode="email" />
          <Field
            value={password}
            onChangeText={setPassword}
            placeholder="Palavra-passe"
            secureTextEntry
            autoComplete={mode === 'signIn' ? 'current-password' : 'new-password'}
            onSubmitEditing={submit}
          />
        </View>
        {message && (
          <Text variant="meta" color={message.error ? 'danger' : 'success'} style={{ marginTop: space[3], textAlign: 'center' }}>{message.text}</Text>
        )}
        <Button kind="primary" title={mode === 'signIn' ? 'Entrar' : 'Criar conta'} onPress={submit} disabled={busy || !email || password.length < 6} style={{ marginTop: space[5], minHeight: 44 }} />
        <Button
          title={mode === 'signIn' ? 'Ainda não tenho conta' : 'Já tenho conta'}
          onPress={() => {
            setMode(mode === 'signIn' ? 'signUp' : 'signIn');
            setMessage(null);
          }}
          style={{ marginTop: space[2], alignSelf: 'center' }}
        />
      </View>
    </KeyboardAvoidingView>
  );
}

function translate(message: string): string {
  if (/invalid login credentials/i.test(message)) return 'Email ou palavra-passe errados.';
  if (/email not confirmed/i.test(message)) return 'Ainda falta confirmar o email — procura a mensagem na caixa de entrada.';
  if (/already registered/i.test(message)) return 'Já existe uma conta com este email.';
  if (/password should be/i.test(message)) return 'A palavra-passe tem de ter pelo menos 6 caracteres.';
  if (/rate limit/i.test(message)) return 'Demasiadas tentativas. Espera um pouco e tenta outra vez.';
  return message;
}

const styles = StyleSheet.create({
  page: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space[5] },
  column: { width: '100%', maxWidth: 340 },
  logo: { width: 72, height: 72, borderRadius: radius.xl, alignSelf: 'center', marginBottom: space[6] },
});
