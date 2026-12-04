import { View } from 'react-native';

import { useTranslation } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';

import { Icon } from './Icon';
import { Text } from './Text';

/** Standard notice shown under every projection and report. */
export function Disclaimer({ variant = 'projection' }: { readonly variant?: 'projection' | 'comparison' | 'demo' }) {
  const { colors, spacing } = useTheme();
  const { t } = useTranslation();
  return (
    <View style={{ flexDirection: 'row', gap: spacing.sm, paddingVertical: spacing.md }} accessibilityRole="text">
      <Icon name="info" size={14} color={colors.textTertiary} style={{ marginTop: 2 }} />
      <Text variant="footnote" color="textTertiary" style={{ flex: 1 }}>
        {t(`disclaimer.${variant}`)}
      </Text>
    </View>
  );
}
