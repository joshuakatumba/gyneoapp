import { supabase, isSupabaseConfigured } from './supabase.js';

/**
 * Get the currently signed-in user, or null.
 * @returns {Promise<import('@supabase/supabase-js').User | null>}
 */
export async function getSessionUser() {
  if (!isSupabaseConfigured || !supabase) {
    return null;
  }
  const { data, error } = await supabase.auth.getSession();
  if (error) {
    console.error('Supabase getSession error:', error);
    return null;
  }
  return data?.session?.user ?? null;
}

/**
 * Listen for auth state changes (sign in, sign out, token refresh).
 * @param {(user: import('@supabase/supabase-js').User | null) => void} callback
 * @returns {() => void} Unsubscribe function
 */
export function onAuthChange(callback) {
  if (!isSupabaseConfigured || !supabase) {
    callback(null);
    return () => {};
  }

  const { data } = supabase.auth.onAuthStateChange((_event, session) => {
    callback(session?.user ?? null);
  });

  return () => {
    data.subscription.unsubscribe();
  };
}

/**
 * Sign in an existing user with email and password.
 * @param {string} email
 * @param {string} password
 */
export async function signInWithEmail(email, password) {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Supabase is not configured. Check your .env file.');
  }
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });
  if (error) throw error;
  return data;
}

/**
 * Create a new account with email and password.
 * @param {string} email
 * @param {string} password
 */
export async function signUpWithEmail(email, password) {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Supabase is not configured. Check your .env file.');
  }
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: window.location.origin,
    },
  });
  if (error) throw error;
  return data;
}

/**
 * Sign out the current user.
 */
export async function signOut() {
  if (!isSupabaseConfigured || !supabase) {
    return;
  }
  const { error } = await supabase.auth.signOut();
  if (error) {
    console.error('Supabase signOut error:', error);
  }
}

