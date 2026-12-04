import { Pressable, View } from 'react-native';

import { Icon, Text } from '@/components/ui';
import { useTranslation } from '@/i18n';
import { useSettings } from '@/stores/settings';
import { useTheme } from '@/theme/ThemeProvider';

/** Shown wherever sample records appear, with a one-tap way to hide them. */
export function SampleBanner() {
  const { t } = useTranslation();
  const { colors, radii, spacing } = useTheme();
  const setShow = useSettings((s) => s.setShowSampleData);
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.sm,
        backgroundColor: colors.infoSoft,
        borderRadius: radii.md,
        padding: spacing.md,
        marginBottom: spacing.lg,
      }}
      accessibilityRole="summary"
    >
      <Icon name="info" size={16} color={colors.info} />
      <View style={{ flex: 1 }}>
        <Text variant="footnote">{t('home.sampleBanner')}</Text>
        <Text variant="caption" color="textSecondary">
          {t('disclaimer.demo')}
        </Text>
      </View>
      <Pressable onPress={() => setShow(false)} accessibilityRole="button" hitSlop={8} testID="hide-sample-data">
        <Text variant="subhead" color="accentText">
          {t('home.sampleTurnOff')}
        </Text>
      </Pressable>
    </View>
  );
}
