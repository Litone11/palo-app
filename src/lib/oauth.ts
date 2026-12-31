import { returnTo, supabase, type OAuthProvider } from './supabase';

/** Entrar com um fornecedor. Na web a página vai até lá e volta pelo endereço. Devolve o erro, se houver. */
export async function signInWith(provider: OAuthProvider): Promise<string | null> {
  const { error } = await supabase.auth.signInWithOAuth({ provider, options: { redirectTo: returnTo('sign-in') } });
  return error?.message ?? null;
}

/** Na web é o cliente do Supabase que lê o código do endereço. */
export const tradeCode = async (_code: string): Promise<string | null> => null;
