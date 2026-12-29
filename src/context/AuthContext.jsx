import { createContext, useContext, useEffect, useState } from 'react';
import { MIN_PASSWORD_LENGTH } from '../lib/constants.js';
import { isSupabaseConfigured, supabase } from '../lib/supabase.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setLoading(false);
      return;
    }

    let mounted = true;
    supabase.auth.getSession().then(({ data, error }) => {
      if (!mounted) return;
      if (!error) {
        setUser(data.session?.user ?? null);
      }
      setLoading(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (mounted) {
        setUser(session?.user ?? null);
      }
    });

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  async function login(email, password) {
    const cleanEmail = String(email ?? '').trim();
    if (!cleanEmail) throw new Error('Email wajib diisi.');
    if (String(password ?? '').length < MIN_PASSWORD_LENGTH) {
      throw new Error(`Password minimal ${MIN_PASSWORD_LENGTH} karakter.`);
    }

    if (!isSupabaseConfigured) {
      const previewUser = { id: 'preview-user', email: cleanEmail };
      setUser(previewUser);
      return { user: previewUser };
    }

    const { data, error } = await supabase.auth.signInWithPassword({
      email: cleanEmail,
      password,
    });
    if (error) throw new Error(error.message);
    return data;
  }

  async function register(email, password) {
    const cleanEmail = String(email ?? '').trim();
    if (!cleanEmail) throw new Error('Email wajib diisi.');
    if (String(password ?? '').length < MIN_PASSWORD_LENGTH) {
      throw new Error(`Password minimal ${MIN_PASSWORD_LENGTH} karakter.`);
    }

    if (!isSupabaseConfigured) {
      return {
        user: { id: 'preview-user', email: cleanEmail },
        needsEmailConfirmation: false,
        previewRegistered: true,
      };
    }

    const { data, error } = await supabase.auth.signUp({
      email: cleanEmail,
      password,
    });
    if (error) throw new Error(error.message);

    return {
      user: data.user,
      needsEmailConfirmation: !data.session,
    };
  }

  async function logout() {
    if (!isSupabaseConfigured) {
      setUser(null);
      return;
    }

    const { error } = await supabase.auth.signOut();
    if (error) throw new Error(error.message);
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isPreviewMode: !isSupabaseConfigured,
        login,
        register,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth harus digunakan di dalam AuthProvider');
  }
  return ctx;
}
