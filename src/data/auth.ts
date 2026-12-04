/**
 * Authentication with Supabase: email + password, email magic link, and
 * Sign in with Apple (required by App Store guideline 4.8 whenever another
 * third-party login is offered, and the most private option on iOS).
 */
import type { Session } from '@supabase/supabase-js';
import * as AppleAuthentication from 'expo-apple-authentication';
import { CryptoDigestAlgorithm, digestStringAsync, randomUUID } from 'expo-crypto';
import { Platform } from 'react-native';
import { create } from 'zustand';

import { brand } from '@/brand';

import { isSupabaseConfigured, supabase } from './supabase';

interface AuthState {
  readonly session: Session | null;
  readonly initialized: boolean;
}

export const useAuth = create<AuthState>(() => ({ session: null, initialized: !isSupabaseConfigured }));

let started = false;
/** Subscribe to auth changes once at app start. */
export function startAuthListener(): void {
  if (started || !supabase) return;
  started = true;
  void supabase.auth.getSession().then(({ data }) => useAuth.setState({ session: data.session, initialized: true }));
  supabase.auth.onAuthStateChange((_event, session) => useAuth.setState({ session, initialized: true }));
}

export class AuthUnavailableError extends Error {
  constructor() {
    super('Accounts are not configured for this build.');
  }
}

function client() {
  if (!supabase) throw new AuthUnavailableError();
  return supabase;
}

export async function signInWithPassword(email: string, password: string) {
  const { error } = await client().auth.signInWithPassword({ email: email.trim(), password });
  if (error) throw error;
}

export async function signUpWithPassword(email: string, password: string) {
  const { data, error } = await client().auth.signUp({
    email: email.trim(),
    password,
    options: { emailRedirectTo: `${brand.scheme}://auth-callback` },
  });
  if (error) throw error;
  return { needsConfirmation: !data.session };
}

export async function sendMagicLink(email: string) {
  const { error } = await client().auth.signInWithOtp({
    email: email.trim(),
    options: { emailRedirectTo: `${brand.scheme}://auth-callback` },
  });
  if (error) throw error;
}

export async function sendPasswordReset(email: string) {
  const { error } = await client().auth.resetPasswordForEmail(email.trim(), {
    redirectTo: `${brand.scheme}://auth-callback?next=reset-password`,
  });
  if (error) throw error;
}

/** Exchanges the one-time code from an email link (PKCE flow) for a session. */
export async function completeEmailLink(code: string) {
  const { error } = await client().auth.exchangeCodeForSession(code);
  if (error) throw error;
}

export async function updatePassword(password: string) {
  const { error } = await client().auth.updateUser({ password });
  if (error) throw error;
}

export async function isAppleSignInAvailable(): Promise<boolean> {
  if (Platform.OS !== 'ios' || !isSupabaseConfigured) return false;
  return AppleAuthentication.isAvailableAsync();
}

/**
 * Native Sign in with Apple. A random nonce is hashed for Apple and the raw
 * value is sent to Supabase, which verifies the ID token against it.
 */
export async function signInWithApple(): Promise<'signed_in' | 'cancelled'> {
  const rawNonce = randomUUID();
  const hashedNonce = await digestStringAsync(CryptoDigestAlgorithm.SHA256, rawNonce);
  try {
    const credential = await AppleAuthentication.signInAsync({
      requestedScopes: [
        AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
        AppleAuthentication.AppleAuthenticationScope.EMAIL,
      ],
      nonce: hashedNonce,
    });
    if (!credential.identityToken) throw new Error('Apple did not return an identity token.');
    const { error } = await client().auth.signInWithIdToken({
      provider: 'apple',
      token: credential.identityToken,
      nonce: rawNonce,
    });
    if (error) throw error;
    return 'signed_in';
  } catch (e) {
    if (e && typeof e === 'object' && 'code' in e && e.code === 'ERR_REQUEST_CANCELED') return 'cancelled';
    throw e;
  }
}

export async function signOut() {
  if (supabase) await supabase.auth.signOut();
}

/** Calls the delete-account Edge Function, then clears the local session. */
export async function deleteAccount() {
  const db = client();
  const { error } = await db.functions.invoke('delete-account', { method: 'POST' });
  if (error) throw error;
  await db.auth.signOut();
}
