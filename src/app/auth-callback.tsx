/**
 * Target of email links (sign-up confirmation, magic link, password reset):
 * propora://auth-callback?code=…[&next=reset-password]. Exchanges the
 * one-time code for a session (PKCE) and continues.
 */
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { EmptyState, Screen, Text } from '@/components/ui';
import { completeEmailLink } from '@/data/auth';
import { useTranslation } from '@/i18n';
import { reportError } from '@/lib/monitoring';
import { useTheme } from '@/theme/ThemeProvider';

export default function AuthCallbackScreen() {
  const params = useLocalSearchParams<{ code?: string; next?: string; error_description?: string }>();
  const { t } = useTranslation();
  const { colors, spacing } = useTheme();
  const [exchangeFailed, setFailed] = useState(false);
  const failed = !params.code || exchangeFailed;
  const handled = useRef(false);

  useEffect(() => {
    if (handled.current || !params.code) return;
    handled.current = true;
    completeEmailLink(params.code)
      .then(() => router.replace(params.next === 'reset-password' ? '/reset-password' : '/(tabs)'))
      .catch((e) => {
        reportError(e);
        setFailed(true);
      });
  }, [params.code, params.next]);

  return (
    <Screen underHeader scroll={false} testID="auth-callback">
      {failed ? (
        <EmptyState
          icon="warning"
          title={t('common.errorTitle')}
          body={t('auth.linkFailed')}
          actionLabel={t('auth.signIn')}
          onAction={() => router.replace('/sign-in')}
        />
      ) : (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md }}>
          <ActivityIndicator color={colors.accent} />
          <Text color="textSecondary">{t('auth.signingIn')}</Text>
        </View>
      )}
    </Screen>
  );
}
