/** Set a new password after following a password reset email. */
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert } from 'react-native';

import { Button, Screen, Section, TextField } from '@/components/ui';
import { updatePassword } from '@/data/auth';
import { useTranslation } from '@/i18n';
import { reportError } from '@/lib/monitoring';

export default function ResetPasswordScreen() {
  const { t } = useTranslation();
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (password.length < 8) {
      setError(t('validation.passwordTooShort'));
      return;
    }
    setError(undefined);
    setBusy(true);
    try {
      await updatePassword(password);
      Alert.alert(t('auth.passwordUpdated'));
      router.replace('/(tabs)');
    } catch (e) {
      reportError(e);
      Alert.alert(t('common.errorTitle'), t('auth.linkFailed'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen
      underHeader
      footer={<Button label={t('auth.setPassword')} onPress={() => void submit()} loading={busy} fullWidth testID="reset-submit" />}
    >
      <Section>
        <TextField
          label={t('auth.newPassword')}
          hint={t('auth.passwordHint')}
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoCapitalize="none"
          autoComplete="new-password"
          textContentType="newPassword"
          error={error}
          testID="reset-password"
        />
      </Section>
    </Screen>
  );
}
