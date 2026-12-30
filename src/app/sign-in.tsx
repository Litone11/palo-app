import { Redirect, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AuthMessage, AuthPage, type AuthNote } from '@/components/AuthPage';
import { useAuth } from '@/lib/auth';
import { authMessage, enabledProviders, returnError, returnMessage, returnTo, supabase, type OAuthProvider } from '@/lib/supabase';
import { macShell } from '@/lib/web';
import { space } from '@/theme/tokens';
import { useColors } from '@/theme/theme';
import { Button, Field, Text, type IconName } from '@/ui';

type Mode = 'signIn' | 'signUp' | 'forgot';

const words: Record<Mode, { title: string; subtitle: string; action: string }> = {
  signIn: { title: 'Bem-vindo de volta', subtitle: 'Tarefas e notas, arrumadas por projetos e áreas.', action: 'Entrar' },
  signUp: { title: 'Criar conta', subtitle: 'Tarefas e notas, arrumadas por projetos e áreas.', action: 'Criar conta' },
  forgot: { title: 'Mudar a palavra-passe', subtitle: 'Enviamos-te um link por email para escolheres uma nova.', action: 'Enviar link' },
};
const providerLook: Record<OAuthProvider, { label: string; icon: IconName }> = {
  google: { label: 'Continuar com o Google', icon: 'logo-google' },
  apple: { label: 'Continuar com a Apple', icon: 'logo-apple' },
  github: { label: 'Continuar com o GitHub', icon: 'logo-github' },
};

/**
 * Entrar, criar conta ou pedir uma palavra-passe nova. A conta é o que junta
 * os dados do Mac, do Windows e do browser.
 */
export default function SignIn() {
  const c = useColors();
  const { session, loading } = useAuth();
  const params = useLocalSearchParams<{ mode?: string }>();
  const [mode, setMode] = useState<Mode>(params.mode === 'forgot' ? 'forgot' : 'signIn');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<AuthNote>(returnError && params.mode !== 'forgot' ? { text: returnMessage(returnError), error: true } : null);
  const [providers, setProviders] = useState<OAuthProvider[]>([]);

  useEffect(() => {
    let gone = false;
    enabledProviders().then((p) => !gone && setProviders(p));
    return () => {
      gone = true;
    };
  }, []);

  // A voltar do OAuth ou do email, a sessão ainda está a ser lida do endereço.
  if (loading) return null;
  if (session) return <Redirect href="/" />;

  const go = (next: Mode) => {
    setMode(next);
    setNote(null);
  };
  const ready = !busy && !!email.trim() && (mode === 'forgot' || password.length >= 6);

  const submit = async () => {
    if (!ready) return;
    setBusy(true);
    setNote(null);
    const address = email.trim();
    if (mode === 'forgot') {
      const { error } = await supabase.auth.resetPasswordForEmail(address, { redirectTo: returnTo('reset-password') });
      setBusy(false);
      // Não se diz se a conta existe: seria uma forma de descobrir quem usa a app.
      setNote(
        error
          ? { text: authMessage(error.message), error: true }
          : { text: `Se houver uma conta com este email, o link chega daqui a pouco.${macShell ? ' Abre-o neste Mac.' : ''}`, error: false },
      );
      return;
    }
    const { data, error } =
      mode === 'signIn'
        ? await supabase.auth.signInWithPassword({ email: address, password })
        : // Sem o endereço de volta, o link do email ia para o Site URL do Supabase.
          await supabase.auth.signUp({ email: address, password, options: { emailRedirectTo: returnTo('sign-in') } });
    setBusy(false);
    if (error) setNote({ text: authMessage(error.message), error: true });
    else if (mode === 'signUp' && !data.session) setNote({ text: 'Conta criada. Confirma o email que te enviámos e volta para entrar.', error: false });
  };

  const enterWith = async (provider: OAuthProvider) => {
    setNote(null);
    const { error } = await supabase.auth.signInWithOAuth({ provider, options: { redirectTo: returnTo('sign-in') } });
    if (error) setNote({ text: authMessage(error.message), error: true });
    // Na app do Mac a página fica aqui, e entra-se no browser.
    else if (macShell) setNote({ text: 'Continua no browser que se abriu.', error: false });
  };

  const { title, subtitle, action } = words[mode];
  return (
    <AuthPage title={title} subtitle={subtitle}>
      {mode !== 'forgot' && providers.length > 0 && (
        <>
          <View style={{ gap: space[2] }}>
            {providers.map((p) => (
              <Button key={p} kind="secondary" icon={providerLook[p].icon} title={providerLook[p].label} onPress={() => enterWith(p)} style={{ minHeight: 44 }} />
            ))}
          </View>
          <View style={styles.or}>
            <View style={[styles.line, { backgroundColor: c.separator }]} />
            <Text variant="meta" color="textTertiary">ou com o email</Text>
            <View style={[styles.line, { backgroundColor: c.separator }]} />
          </View>
        </>
      )}
      <View style={{ gap: space[2] }}>
        <Field value={email} onChangeText={setEmail} placeholder="Email" autoCapitalize="none" autoComplete="email" keyboardType="email-address" inputMode="email" onSubmitEditing={submit} />
        {mode !== 'forgot' && (
          <Field
            value={password}
            onChangeText={setPassword}
            placeholder="Palavra-passe"
            secureTextEntry
            autoComplete={mode === 'signIn' ? 'current-password' : 'new-password'}
            onSubmitEditing={submit}
          />
        )}
      </View>
      <AuthMessage note={note} />
      <Button kind="primary" title={action} onPress={submit} disabled={!ready} style={{ marginTop: space[5], minHeight: 44 }} />
      <View style={{ marginTop: space[2], alignItems: 'center' }}>
        {mode === 'signIn' && <Button title="Esqueci-me da palavra-passe" onPress={() => go('forgot')} />}
        {mode === 'forgot' ? (
          <Button title="Voltar a entrar" onPress={() => go('signIn')} />
        ) : (
          <Button title={mode === 'signIn' ? 'Ainda não tenho conta' : 'Já tenho conta'} onPress={() => go(mode === 'signIn' ? 'signUp' : 'signIn')} />
        )}
      </View>
    </AuthPage>
  );
}

const styles = StyleSheet.create({
  or: { flexDirection: 'row', alignItems: 'center', gap: space[3], marginVertical: space[4] },
  line: { flex: 1, height: StyleSheet.hairlineWidth },
});
