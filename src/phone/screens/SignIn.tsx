import Ionicons from '@expo/vector-icons/Ionicons';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useEffectEvent, useState, type ReactNode } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuth } from '@/lib/auth';
import { tradeCode } from '@/lib/oauth';
import { returnMessage } from '@/lib/supabase';
import { providerNames, signInWords, useNewPassword, useSignIn, type AuthNote } from '@/lib/useSignIn';

import { Paw } from '../Glyphs';
import { BigPress, LineInput, Press, Words } from '../kit';
import { C } from '../look';
import { useSay } from '../toast';

type Back = { mode?: string; code?: string; error?: string; error_code?: string };

/** O link do email volta à app com um código; enquanto se troca por uma sessão, espera-se. */
function useReturn(onProblem?: () => void) {
  const { code } = useLocalSearchParams<Back>();
  const [settled, setSettled] = useState('');
  const problem = useEffectEvent(() => onProblem?.());
  useEffect(() => {
    if (!code) return;
    let gone = false;
    tradeCode(code).then((error) => {
      if (gone) return;
      if (error) problem();
      setSettled(code);
    });
    return () => {
      gone = true;
    };
  }, [code]);
  return !!code && settled !== code;
}

export default function SignIn() {
  const { session, loading, recovering } = useAuth();
  const params = useLocalSearchParams<Back>();
  const failed = params.error_code ?? params.error;
  const { mode, go, email, setEmail, password, setPassword, note, setNote, providers, ready, submit, enterWith } = useSignIn(
    params.mode === 'forgot' ? 'forgot' : 'signIn',
    failed ? { text: returnMessage(failed), error: true } : null,
  );
  const returning = useReturn(() => setNote({ text: returnMessage('otp_expired'), error: true }));

  if (recovering) return <Redirect href="/reset-password" />;
  if (session) return <Redirect href="/" />;
  if (loading || returning) return <Waiting />;

  const { title, subtitle, action } = signInWords[mode];
  return (
    <Page title={title} subtitle={subtitle}>
      <LineInput value={email} onChangeText={setEmail} placeholder="Email" accessibilityLabel="Email" autoCapitalize="none" autoCorrect={false} autoComplete="email" textContentType="username" keyboardType="email-address" returnKeyType="next" onSubmitEditing={submit} submitBehavior="submit" />
      {mode !== 'forgot' && (
        <LineInput
          value={password}
          onChangeText={setPassword}
          placeholder="Palavra-passe"
          accessibilityLabel="Palavra-passe"
          secureTextEntry
          autoCapitalize="none"
          autoComplete={mode === 'signIn' ? 'current-password' : 'new-password'}
          textContentType={mode === 'signIn' ? 'password' : 'newPassword'}
          returnKeyType="go"
          onSubmitEditing={submit}
        />
      )}
      <Message note={note} />
      <BigPress title={action} onPress={submit} disabled={!ready} />
      {mode !== 'forgot' && providers.map((p) => (
        <BigPress key={p} quiet title={providerNames[p]} glyph={<Ionicons name={`logo-${p}`} size={19} color={C.ink} />} onPress={() => enterWith(p)} />
      ))}
      <View style={styles.links}>
        {mode === 'signIn' && <TextLink title="Esqueci-me da palavra-passe" onPress={() => go('forgot')} />}
        {mode === 'forgot' ? (
          <TextLink title="Voltar a entrar" onPress={() => go('signIn')} />
        ) : (
          <TextLink title={mode === 'signIn' ? 'Ainda não tenho conta' : 'Já tenho conta'} onPress={() => go(mode === 'signIn' ? 'signUp' : 'signIn')} />
        )}
      </View>
    </Page>
  );
}

/** Escolher uma palavra-passe nova: pelo link do email, que traz a sessão, ou pelas Definições. */
export function NewPassword() {
  const { session, loading, endRecovery } = useAuth();
  const say = useSay();
  const returning = useReturn();
  const leave = () => {
    endRecovery();
    router.replace('/');
  };
  const { password, setPassword, again, setAgain, note, ready, submit } = useNewPassword(() => {
    say('Palavra-passe mudada');
    leave();
  });

  if (loading || returning) return <Waiting />;
  if (!session) {
    return (
      <Page title="Este link já não serve" subtitle="Os links para mudar a palavra-passe só funcionam uma vez, durante pouco tempo e no telemóvel onde os pediste.">
        <BigPress title="Pedir outro link" onPress={() => router.replace({ pathname: '/sign-in', params: { mode: 'forgot' } })} />
      </Page>
    );
  }
  return (
    <Page title="Palavra-passe nova" subtitle={`Para a conta ${session.user.email ?? ''}`}>
      <LineInput value={password} onChangeText={setPassword} placeholder="6 ou mais caracteres" accessibilityLabel="Palavra-passe nova" secureTextEntry autoCapitalize="none" autoComplete="new-password" textContentType="newPassword" autoFocus onSubmitEditing={submit} submitBehavior="submit" />
      <LineInput value={again} onChangeText={setAgain} placeholder="Outra vez, para confirmar" accessibilityLabel="Confirmar a palavra-passe" secureTextEntry autoCapitalize="none" autoComplete="new-password" textContentType="newPassword" returnKeyType="go" onSubmitEditing={submit} />
      <Message note={note} />
      <BigPress title="Guardar" onPress={submit} disabled={!ready} />
      <View style={styles.links}><TextLink title="Agora não" onPress={leave} /></View>
    </Page>
  );
}

function Page({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: C.bg }}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.page, { paddingTop: insets.top + 40, paddingBottom: insets.bottom + 24 }]}>
        <View style={styles.trail}>
          {[0, 1, 2, 3].map((i) => (
            <View key={i} style={{ transform: [{ translateY: i % 2 ? 6 : -6 }, { rotate: i % 2 ? '100deg' : '80deg' }] }}><Paw size={24} color={i < 3 ? C.acc : C.idle} /></View>
          ))}
        </View>
        <Words accessibilityRole="header" weight="display" size={32} line={38} style={{ letterSpacing: -0.8 }}>{title}</Words>
        <Words size={16} line={23} color={C.sec} style={{ marginTop: 6, marginBottom: 18 }}>{subtitle}</Words>
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const Waiting = () => (
  <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: C.bg }}>
    <ActivityIndicator color={C.sec} />
  </View>
);

const Message = ({ note }: { note: AuthNote }) =>
  note && <Words size={14} line={20} color={note.error ? C.danger : C.acc} accessibilityLiveRegion="polite" style={{ paddingHorizontal: 4 }}>{note.text}</Words>;

const TextLink = ({ title, onPress }: { title: string; onPress: () => void }) => (
  <Press onPress={onPress} style={styles.link}>
    <Words weight="medium" color={C.sec}>{title}</Words>
  </Press>
);

const styles = StyleSheet.create({
  page: { flexGrow: 1, width: '100%', maxWidth: 460, alignSelf: 'center', paddingHorizontal: 24, gap: 10, justifyContent: 'center' },
  trail: { flexDirection: 'row', gap: 9, paddingVertical: 8, marginBottom: 10 },
  links: { alignItems: 'center', marginTop: 4 },
  link: { minHeight: 44, paddingHorizontal: 12, justifyContent: 'center' },
});
