import { View } from 'react-native';

import { Badge, Text } from '@/components/ui';
import { useTranslation } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';

/** A row's headline amount with an optional "Sample" badge, on its own line under the title. */
export function RowFigure({ value, negative, sample }: { readonly value?: string; readonly negative?: boolean; readonly sample?: boolean }) {
  const { t } = useTranslation();
  const { spacing } = useTheme();
  if (!value && !sample) return null;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm }}>
      {value ? (
        <Text variant="figureS" color={negative ? 'negative' : 'text'}>
          {value}
        </Text>
      ) : null}
      {sample ? <Badge label={t('common.sample')} tone="info" /> : null}
    </View>
  );
}
