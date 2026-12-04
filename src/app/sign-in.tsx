import { Redirect } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, View } from 'react-native';

import { Button, Card, Field, T } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { space } from '@/theme/palette';
import { useColors } from '@/theme/theme';

/**
 * Entrar ou criar conta com email e palavra-passe. A conta é o que junta os
 * dados do iPhone, do Mac, do Windows e do browser.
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
    setBusy(true);
    setMessage(null);
    const credentials = { email: email.trim(), password };
    const { data, error } =
      mode === 'signIn' ? await supabase.auth.signInWithPassword(credentials) : await supabase.auth.signUp(credentials);
    setBusy(false);
    if (error) setMessage({ text: translate(error.message), error: true });
    else if (mode === 'signUp' && !data.session)
      setMessage({ text: 'Conta criada. Abre o email de confirmação que te enviámos e depois entra aqui.', error: false });
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[styles.page, { backgroundColor: c.bg }]}>
      <View style={styles.column}>
        <View style={[styles.logo, { backgroundColor: c.accent }]}>
          <T variant="title" tone="onAccent" style={{ fontWeight: '800' }}>P</T>
        </View>
        <T variant="display" style={{ textAlign: 'center' }}>PALO</T>
        <T variant="label" tone="textMuted" style={{ textAlign: 'center', marginBottom: space.xl }}>
          Tarefas e notas, arrumadas por projetos, áreas e recursos.
        </T>
        <Card style={{ gap: space.md }}>
          <Field value={email} onChangeText={setEmail} placeholder="Email" autoCapitalize="none" autoComplete="email" keyboardType="email-address" inputMode="email" />
          <Field
            value={password}
            onChangeText={setPassword}
            placeholder="Palavra-passe"
            secureTextEntry
            autoComplete={mode === 'signIn' ? 'current-password' : 'new-password'}
            onSubmitEditing={submit}
          />
          {message && <T variant="label" tone={message.error ? 'overdue' : 'success'}>{message.text}</T>}
          <Button title={mode === 'signIn' ? 'Entrar' : 'Criar conta'} onPress={submit} disabled={busy || !email || password.length < 6} />
          <Button
            kind="ghost"
            title={mode === 'signIn' ? 'Ainda não tenho conta' : 'Já tenho conta'}
            onPress={() => {
              setMode(mode === 'signIn' ? 'signUp' : 'signIn');
              setMessage(null);
            }}
          />
        </Card>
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
  page: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space.lg },
  column: { width: '100%', maxWidth: 380 },
  logo: { width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center', alignSelf: 'center', marginBottom: space.md },
});
