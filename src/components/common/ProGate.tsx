import { View } from 'react-native';

import { Button, Card, Icon, Text } from '@/components/ui';
import { openPaywall } from '@/features/subscription/usePlan';
import type { ProFeature } from '@/features/subscription/plan';
import { useTranslation } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';

/** Explains that a feature is part of Pro, with a way to see plans. Never blocks the rest of the screen. */
export function ProGate({ feature, message }: { readonly feature: ProFeature; readonly message?: string }) {
  const { t } = useTranslation();
  const { colors, spacing } = useTheme();
  return (
    <Card tone="muted">
      <View style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'center' }}>
        <Icon name="premium" size={22} color={colors.accentText} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="headline">{t('subscription.locked')}</Text>
          <Text variant="footnote" color="textSecondary">
            {message ?? t(`subscription.features.${feature}`)}
          </Text>
        </View>
      </View>
      <Button
        label={t('subscription.seePlans')}
        size="sm"
        variant="secondary"
        onPress={() => openPaywall(feature)}
        style={{ marginTop: spacing.md, alignSelf: 'flex-start' }}
        testID={`pro-gate-${feature}`}
      />
    </Card>
  );
}
