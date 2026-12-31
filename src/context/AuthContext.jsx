import { createContext, useContext, useEffect, useState } from 'react';
import { MIN_PASSWORD_LENGTH } from '../lib/constants.js';
import { mapAuthError } from '../lib/errors.js';
import { isSupabaseConfigured, showPreviewBanner, supabase } from '../lib/supabase.js';
import { updateProfileDisplayName } from '../services/securityPin.js';

const AuthContext = createContext(null);

async function fetchUserProfile(userId) {
  if (!supabase || !userId) return null;
  const { data, error } = await supabase
    .from('profiles')
    .select('id, email, display_name, created_at')
    .eq('id', userId)
    .maybeSingle();

  if (error) {
    // Graceful fallback if Migration 004 (display_name) hasn't been applied yet
    const fallback = await supabase
      .from('profiles')
      .select('id, email, created_at')
      .eq('id', userId)
      .maybeSingle();
    return fallback.error ? null : fallback.data;
  }
  return data;
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isPasswordRecovery, setIsPasswordRecovery] = useState(false);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setLoading(false);
      return;
    }

    let mounted = true;

    async function loadSession() {
      try {
        const { data, error } = await supabase.auth.getSession();
        if (!mounted) return;
        const sessionUser = !error ? data.session?.user ?? null : null;
        setUser(sessionUser);
        if (sessionUser) {
          const userProfile = await fetchUserProfile(sessionUser.id);
          if (mounted) setProfile(userProfile);
        }
      } finally {
        if (mounted) setLoading(false);
      }
    }

    loadSession();

    const { data: listener } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (!mounted) return;
      if (event === 'PASSWORD_RECOVERY') {
        setIsPasswordRecovery(true);
      } else if (event === 'SIGNED_OUT') {
        setIsPasswordRecovery(false);
      }

      const nextUser = session?.user ?? null;
      setUser(nextUser);
      if (nextUser) {
        const userProfile = await fetchUserProfile(nextUser.id);
        if (mounted) setProfile(userProfile);
      } else {
        setProfile(null);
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
      setProfile({ id: previewUser.id, email: previewUser.email, created_at: null });
      return { user: previewUser };
    }

    const { data, error } = await supabase.auth.signInWithPassword({
      email: cleanEmail,
      password,
    });
    if (error) throw new Error(mapAuthError(error));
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

    const redirectTo =
      typeof window !== 'undefined' ? window.location.origin : undefined;

    const { data, error } = await supabase.auth.signUp({
      email: cleanEmail,
      password,
      options: redirectTo ? { emailRedirectTo: redirectTo } : undefined,
    });
    if (error) throw new Error(mapAuthError(error));

    return {
      user: data.user,
      needsEmailConfirmation: !data.session,
    };
  }

  async function requestPasswordReset(email) {
    const cleanEmail = String(email ?? '').trim();
    if (!cleanEmail) throw new Error('Email wajib diisi.');

    if (!isSupabaseConfigured) {
      return { previewResetRequested: true };
    }

    const redirectTo =
      typeof window !== 'undefined'
        ? `${window.location.origin}/reset-password`
        : undefined;

    const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
      redirectTo,
    });
    if (error) throw new Error(mapAuthError(error));

    return { sent: true };
  }

  async function updatePassword(newPassword) {
    if (String(newPassword ?? '').length < MIN_PASSWORD_LENGTH) {
      throw new Error(`Password minimal ${MIN_PASSWORD_LENGTH} karakter.`);
    }

    if (!isSupabaseConfigured) {
      setIsPasswordRecovery(false);
      return { previewUpdated: true };
    }

    const { error } = await supabase.auth.updateUser({
      password: newPassword,
    });
    if (error) throw new Error(mapAuthError(error));

    setIsPasswordRecovery(false);
    return { updated: true };
  }

  async function logout() {
    if (!isSupabaseConfigured) {
      setUser(null);
      setProfile(null);
      setIsPasswordRecovery(false);
      return;
    }

    const { error } = await supabase.auth.signOut();
    if (error) throw new Error(mapAuthError(error));
  }

  async function updateDisplayName(displayName) {
    if (!user?.id) throw new Error('Sesi pengguna tidak valid.');
    const updated = await updateProfileDisplayName({
      userId: user.id,
      displayName,
      client: isSupabaseConfigured ? supabase : null,
    });
    setProfile((prev) => ({
      ...(prev ?? { id: user.id, email: user.email }),
      ...updated,
    }));
    return updated;
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        loading,
        isPreviewMode: !isSupabaseConfigured,
        showPreviewBanner,
        isPasswordRecovery,
        login,
        register,
        requestPasswordReset,
        updatePassword,
        updateDisplayName,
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
