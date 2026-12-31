import * as WebBrowser from 'expo-web-browser';

import { returnTo, supabase, type OAuthProvider } from './supabase';

const seen = new Map<string, Promise<string | null>>();

/**
 * Troca o código com que se voltou (`palo://…?code=`) por uma sessão. Um código
 * só serve uma vez, e no Android chega por dois lados: pelo browser e pela rota.
 */
export function tradeCode(code: string): Promise<string | null> {
  let trade = seen.get(code);
  if (!trade) {
    trade = supabase.auth.exchangeCodeForSession(code).then(({ error }) => error?.message ?? null);
    seen.set(code, trade);
  }
  return trade;
}

/** Entrar com um fornecedor, num browser por cima da app. Devolve o erro, se houver. */
export async function signInWith(provider: OAuthProvider): Promise<string | null> {
  const redirectTo = returnTo('sign-in');
  const { data, error } = await supabase.auth.signInWithOAuth({ provider, options: { redirectTo, skipBrowserRedirect: true } });
  if (error) return error.message;
  const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  // Fechou o browser sem entrar: não é um erro.
  if (result.type !== 'success') return null;
  const params = new URL(result.url).searchParams;
  const code = params.get('code');
  return code ? tradeCode(code) : (params.get('error_code') ?? params.get('error') ?? 'access_denied');
}
