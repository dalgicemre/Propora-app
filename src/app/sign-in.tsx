/**
 * Sign in or create an account: email and password, a magic link, or Sign in
 * with Apple on iOS. Accounts are optional; the app works fully as a guest.
 */
import { useQuery } from '@tanstack/react-query';
import * as AppleAuthentication from 'expo-apple-authentication';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { Alert, View } from 'react-native';

import { Button, Card, EmptyState, Screen, Section, Segmented, Text, TextField } from '@/components/ui';
import { brand } from '@/brand';
import {
  isAppleSignInAvailable,
  sendMagicLink,
  sendPasswordReset,
  signInWithApple,
  signInWithPassword,
  signUpWithPassword,
} from '@/data/auth';
import { isSupabaseConfigured } from '@/data/supabase';
import { useTranslation } from '@/i18n';
import { reportError } from '@/lib/monitoring';
import { useTheme } from '@/theme/ThemeProvider';

type Mode = 'signIn' | 'signUp';
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD = 8;

function errorText(e: unknown): string | undefined {
  return e && typeof e === 'object' && 'message' in e && typeof e.message === 'string' ? e.message : undefined;
}

export default function SignInScreen() {
  const { t } = useTranslation();
  const { scheme, spacing, radii } = useTheme();
  const [mode, setMode] = useState<Mode>('signIn');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [busy, setBusy] = useState<'password' | 'link' | 'apple' | null>(null);
  const apple = useQuery({ queryKey: ['apple-sign-in'], queryFn: isAppleSignInAvailable });

  if (!isSupabaseConfigured) {
    return (
      <Screen underHeader>
        <EmptyState icon="lock" title={t('auth.title')} body={t('auth.notConfigured')} actionLabel={t('common.close')} onAction={() => router.back()} />
      </Screen>
    );
  }

  const fail = (e: unknown) => {
    reportError(e);
    Alert.alert(t('common.errorTitle'), errorText(e) ?? t('common.errorBody'));
  };

  const checkEmail = () => {
    const ok = EMAIL.test(email.trim());
    setErrors((x) => ({ ...x, email: ok ? undefined : t('validation.invalidEmail') }));
    return ok;
  };

  const submit = async () => {
    const emailOk = checkEmail();
    const passwordOk = password.length >= MIN_PASSWORD;
    setErrors({ email: emailOk ? undefined : t('validation.invalidEmail'), password: passwordOk ? undefined : t('validation.passwordTooShort') });
    if (!emailOk || !passwordOk) return;
    setBusy('password');
    try {
      if (mode === 'signIn') {
        await signInWithPassword(email, password);
        router.back();
      } else {
        const { needsConfirmation } = await signUpWithPassword(email, password);
        if (needsConfirmation) Alert.alert(t('auth.confirmEmail'));
        else router.back();
      }
    } catch (e) {
      fail(e);
    } finally {
      setBusy(null);
    }
  };

  const magicLink = async () => {
    if (!checkEmail()) return;
    setBusy('link');
    try {
      await sendMagicLink(email);
      Alert.alert(t('auth.magicLinkSent'));
    } catch (e) {
      fail(e);
    } finally {
      setBusy(null);
    }
  };

  const forgot = async () => {
    if (!checkEmail()) return;
    try {
      await sendPasswordReset(email);
      Alert.alert(t('auth.resetSent'));
    } catch (e) {
      fail(e);
    }
  };

  const appleSignIn = async () => {
    setBusy('apple');
    try {
      if ((await signInWithApple()) === 'signed_in') router.back();
    } catch (e) {
      fail(e);
    } finally {
      setBusy(null);
    }
  };

  return (
    <Screen underHeader testID="sign-in-screen">
      <View style={{ gap: spacing.sm, marginBottom: spacing.xl }}>
        <Text variant="display">{t('auth.title')}</Text>
        <Text color="textSecondary">{t('auth.body')}</Text>
      </View>

      {apple.data ? (
        <Section>
          <AppleAuthentication.AppleAuthenticationButton
            buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
            buttonStyle={
              scheme === 'dark'
                ? AppleAuthentication.AppleAuthenticationButtonStyle.WHITE
                : AppleAuthentication.AppleAuthenticationButtonStyle.BLACK
            }
            cornerRadius={radii.md}
            style={{ height: 50, opacity: busy === 'apple' ? 0.6 : 1 }}
            onPress={() => void appleSignIn()}
          />
          <Text variant="caption" color="textTertiary" align="center">
            {t('auth.or')}
          </Text>
        </Section>
      ) : null}

      <Section>
        <Segmented
          value={mode}
          onChange={setMode}
          accessibilityLabel={t('auth.title')}
          options={[
            { value: 'signIn', label: t('auth.signIn') },
            { value: 'signUp', label: t('auth.signUp') },
          ]}
        />
        <TextField
          label={t('auth.email')}
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          textContentType="emailAddress"
          error={errors.email}
          testID="auth-email"
        />
        <TextField
          label={t('auth.password')}
          hint={mode === 'signUp' ? t('auth.passwordHint') : undefined}
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoCapitalize="none"
          autoComplete={mode === 'signUp' ? 'new-password' : 'current-password'}
          textContentType={mode === 'signUp' ? 'newPassword' : 'password'}
          error={errors.password}
          testID="auth-password"
        />
        <Button
          label={mode === 'signIn' ? t('auth.signIn') : t('auth.signUp')}
          onPress={() => void submit()}
          loading={busy === 'password'}
          disabled={busy !== null}
          fullWidth
          testID="auth-submit"
        />
        <Button label={t('auth.magicLink')} variant="secondary" icon="mail" onPress={() => void magicLink()} loading={busy === 'link'} disabled={busy !== null} fullWidth />
        {mode === 'signIn' ? (
          <Button label={t('auth.forgotPassword')} variant="ghost" size="sm" onPress={() => void forgot()} />
        ) : null}
      </Section>

      <Card tone="muted">
        <Text variant="caption" color="textSecondary">
          {t('auth.legal')}
        </Text>
        <View style={{ flexDirection: 'row', gap: spacing.lg, marginTop: spacing.sm }}>
          <Text variant="footnote" color="accentText" accessibilityRole="link" onPress={() => void WebBrowser.openBrowserAsync(brand.web.termsUrl)}>
            {t('profile.terms')}
          </Text>
          <Text variant="footnote" color="accentText" accessibilityRole="link" onPress={() => void WebBrowser.openBrowserAsync(brand.web.privacyPolicyUrl)}>
            {t('profile.privacyPolicy')}
          </Text>
        </View>
      </Card>
    </Screen>
  );
}
