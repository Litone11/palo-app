import { Redirect, useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { AuthMessage, AuthPage } from '@/components/AuthPage';
import { useAuth } from '@/lib/auth';
import { returnError, returnMessage, type OAuthProvider } from '@/lib/supabase';
import { providerNames, signInWords, useSignIn } from '@/lib/useSignIn';
import { space } from '@/theme/tokens';
import { useColors } from '@/theme/theme';
import { Button, Field, Text, type IconName } from '@/ui';

const providerIcon: Record<OAuthProvider, IconName> = { google: 'logo-google', apple: 'logo-apple', github: 'logo-github' };

/**
 * Entrar, criar conta ou pedir uma palavra-passe nova. A conta é o que junta
 * os dados do Mac, do Windows, do browser e do telemóvel.
 */
export default function SignIn() {
  const c = useColors();
  const { session, loading } = useAuth();
  const params = useLocalSearchParams<{ mode?: string }>();
  const forgot = params.mode === 'forgot';
  const { mode, go, email, setEmail, password, setPassword, note, providers, ready, submit, enterWith } = useSignIn(
    forgot ? 'forgot' : 'signIn',
    returnError && !forgot ? { text: returnMessage(returnError), error: true } : null,
  );

  // A voltar do OAuth ou do email, a sessão ainda está a ser lida do endereço.
  if (loading) return null;
  if (session) return <Redirect href="/" />;

  const { title, subtitle, action } = signInWords[mode];
  return (
    <AuthPage title={title} subtitle={subtitle}>
      {mode !== 'forgot' && providers.length > 0 && (
        <>
          <View style={{ gap: space[2] }}>
            {providers.map((p) => (
              <Button key={p} kind="secondary" icon={providerIcon[p]} title={providerNames[p]} onPress={() => enterWith(p)} style={{ minHeight: 44 }} />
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
