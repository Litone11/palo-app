import type { Session } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

import { isDemo } from './demo';
import { supabase } from './supabase';

type AuthState = {
  session: Session | null;
  loading: boolean;
  demo: boolean;
  /** Entrou pelo link de "esqueci-me da palavra-passe": falta escolher a nova. */
  recovering: boolean;
  endRecovery: () => void;
};

const AuthContext = createContext<AuthState>({ session: null, loading: true, demo: false, recovering: false, endRecovery: () => {} });

export function AuthProvider({ children }: { children: ReactNode }) {
  const [demo] = useState(isDemo);
  const [state, setState] = useState<{ session: Session | null; loading: boolean }>({ session: null, loading: !demo });
  const [recovering, setRecovering] = useState(false);
  const endRecovery = useCallback(() => setRecovering(false), []);

  useEffect(() => {
    if (demo) return;
    supabase.auth.getSession().then(({ data }) => setState({ session: data.session, loading: false }));
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      setState({ session, loading: false });
      if (event === 'PASSWORD_RECOVERY') setRecovering(true);
      if (event === 'SIGNED_OUT') setRecovering(false);
    });
    return () => data.subscription.unsubscribe();
  }, [demo]);

  return <AuthContext.Provider value={{ ...state, demo, recovering, endRecovery }}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
