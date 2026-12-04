import type { Session } from '@supabase/supabase-js';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

import { isDemo } from './demo';
import { supabase } from './supabase';

type AuthState = { session: Session | null; loading: boolean; demo: boolean };

const AuthContext = createContext<AuthState>({ session: null, loading: true, demo: false });

export function AuthProvider({ children }: { children: ReactNode }) {
  const [demo] = useState(isDemo);
  const [state, setState] = useState<AuthState>({ session: null, loading: !demo, demo });

  useEffect(() => {
    if (demo) return;
    supabase.auth.getSession().then(({ data }) => setState({ session: data.session, loading: false, demo }));
    const { data } = supabase.auth.onAuthStateChange((_event, session) => setState({ session, loading: false, demo }));
    return () => data.subscription.unsubscribe();
  }, [demo]);

  return <AuthContext.Provider value={state}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
