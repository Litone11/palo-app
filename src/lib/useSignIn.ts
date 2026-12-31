import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

import { signInWith } from './oauth';
import { authMessage, enabledProviders, returnTo, supabase, type OAuthProvider } from './supabase';
import { macShell } from './web';

export type SignInMode = 'signIn' | 'signUp' | 'forgot';
export type AuthNote = { text: string; error: boolean } | null;

export const signInWords: Record<SignInMode, { title: string; subtitle: string; action: string }> = {
  signIn: { title: 'Bem-vindo de volta', subtitle: 'Tarefas e notas, arrumadas por projetos e áreas.', action: 'Entrar' },
  signUp: { title: 'Criar conta', subtitle: 'Tarefas e notas, arrumadas por projetos e áreas.', action: 'Criar conta' },
  forgot: { title: 'Mudar a palavra-passe', subtitle: 'Enviamos-te um link por email para escolheres uma nova.', action: 'Enviar link' },
};
export const providerNames: Record<OAuthProvider, string> = { google: 'Continuar com o Google', apple: 'Continuar com a Apple', github: 'Continuar com o GitHub' };

/** Nas apps, o link do email só serve no aparelho onde se pediu. */
const here = Platform.OS !== 'web' ? ' Abre-o neste telemóvel.' : macShell ? ' Abre-o neste Mac.' : '';

/** O que os ecrãs de entrar fazem, no computador e no telemóvel: entrar, criar conta ou pedir uma palavra-passe nova. */
export function useSignIn(first: SignInMode, returned: AuthNote) {
  const [mode, setMode] = useState<SignInMode>(first);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<AuthNote>(returned);
  const [providers, setProviders] = useState<OAuthProvider[]>([]);

  useEffect(() => {
    let gone = false;
    enabledProviders().then((p) => !gone && setProviders(p));
    return () => {
      gone = true;
    };
  }, []);

  const go = (next: SignInMode) => {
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
      setNote(error ? { text: authMessage(error.message), error: true } : { text: `Se houver uma conta com este email, o link chega daqui a pouco.${here}`, error: false });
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
    const problem = await signInWith(provider);
    if (problem) setNote({ text: authMessage(problem), error: true });
    // Na app do Mac a página fica aqui, e entra-se no browser.
    else if (macShell) setNote({ text: 'Continua no browser que se abriu.', error: false });
  };

  return { mode, go, email, setEmail, password, setPassword, note, setNote, providers, ready, submit, enterWith };
}

/** Escolher uma palavra-passe nova, escrita duas vezes. */
export function useNewPassword(onDone: () => void) {
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<AuthNote>(null);
  const ready = !busy && password.length >= 6 && !!again;
  const submit = async () => {
    if (!ready) return;
    if (password !== again) return setNote({ text: 'As duas palavras-passe não são iguais.', error: true });
    setBusy(true);
    setNote(null);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) return setNote({ text: authMessage(error.message), error: true });
    onDone();
  };
  return { password, setPassword, again, setAgain, note, ready, submit };
}
