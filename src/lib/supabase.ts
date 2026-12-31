import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

import { macShell } from './web';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_KEY;

if (!url || !key) {
  throw new Error('Faltam EXPO_PUBLIC_SUPABASE_URL e EXPO_PUBLIC_SUPABASE_KEY — ver .env.example.');
}

/** A app de telemóvel: não há endereço nem localStorage. */
const native = Platform.OS !== 'web';

/**
 * A sessão vai para o localStorage do browser (o default); no telemóvel, para
 * o AsyncStorage. No render do servidor não há localStorage, e a sessão não se
 * guarda — só existe no cliente.
 */
const isServer = !native && typeof window === 'undefined';

/** O erro com que se voltou de um link do email ou do OAuth, lido antes de o cliente limpar o endereço. */
export const returnError = ((): string | null => {
  if (isServer || native) return null;
  const { search, hash } = window.location;
  for (const params of [new URLSearchParams(search), new URLSearchParams(hash.slice(1))]) {
    const code = params.get('error_code') ?? params.get('error');
    if (code) return code;
  }
  return null;
})();

export const supabase = createClient(url, key, {
  auth: {
    autoRefreshToken: !isServer,
    persistSession: !isServer,
    detectSessionInUrl: !isServer && !native,
    ...(native ? { storage: AsyncStorage } : {}),
    // Na web, o link do email funciona em qualquer browser. Na app do Mac e no
    // telemóvel a volta é por `palo://`, que outra app podia apanhar: com PKCE,
    // o que lá vem só serve a quem fez o pedido.
    flowType: macShell || native ? 'pkce' : 'implicit',
  },
});

// No telemóvel, a sessão só se renova com a app à frente.
if (native) {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}

/** Para onde voltam os links do email e do OAuth. Nas apps abrem o browser, e é o `palo://` que traz de volta. */
export const returnTo = (path: 'sign-in' | 'reset-password') => (macShell || native ? `palo://${path}` : `${window.location.origin}/${path}`);

const known = ['google', 'apple', 'github'] as const;
export type OAuthProvider = (typeof known)[number];

/** Os fornecedores de OAuth ligados no projeto do Supabase: só esses têm botão. */
export async function enabledProviders(): Promise<OAuthProvider[]> {
  try {
    const res = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: key! } });
    if (!res.ok) return [];
    const { external } = (await res.json()) as { external?: Record<string, boolean> };
    return known.filter((p) => external?.[p]);
  } catch {
    return [];
  }
}

/** Os erros da conta, em português. */
export function authMessage(message: string): string {
  if (/invalid login credentials/i.test(message)) return 'Email ou palavra-passe errados.';
  if (/email not confirmed/i.test(message)) return 'Ainda falta confirmar o email — procura a mensagem na caixa de entrada.';
  if (/already registered/i.test(message)) return 'Já existe uma conta com este email.';
  if (/different from the old/i.test(message)) return 'A palavra-passe nova tem de ser diferente da antiga.';
  if (/password should be/i.test(message)) return 'A palavra-passe tem de ter pelo menos 6 caracteres.';
  if (/reauthentication/i.test(message)) return 'Por segurança, termina a sessão e usa "Esqueci-me da palavra-passe".';
  if (/validate email|invalid format|email address .* invalid/i.test(message)) return 'Este email não parece estar certo.';
  if (/rate limit|for security purposes/i.test(message)) return 'Demasiadas tentativas. Espera um pouco e tenta outra vez.';
  if (/failed to fetch|load failed|network/i.test(message)) return 'Sem ligação. Vê a internet e tenta outra vez.';
  return message;
}

/** O que dizer quando se volta com um erro. O texto que vem no endereço não se mostra: qualquer link o podia escrever. */
export function returnMessage(code: string): string {
  if (code === 'otp_expired') return 'Este link já não serve. Pede outro.';
  if (code === 'access_denied') return 'A entrada foi cancelada.';
  return 'Não foi possível entrar. Tenta outra vez.';
}
