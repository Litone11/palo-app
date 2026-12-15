import { createClient } from '@supabase/supabase-js';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_KEY;

if (!url || !key) {
  throw new Error('Faltam EXPO_PUBLIC_SUPABASE_URL e EXPO_PUBLIC_SUPABASE_KEY — ver .env.example.');
}

/**
 * A sessão vai para o localStorage do browser (o default). No render do
 * servidor não há localStorage, e a sessão não se guarda — só existe no cliente.
 */
const isServer = typeof window === 'undefined';

export const supabase = createClient(url, key, {
  auth: {
    autoRefreshToken: !isServer,
    persistSession: !isServer,
    detectSessionInUrl: !isServer,
  },
});
