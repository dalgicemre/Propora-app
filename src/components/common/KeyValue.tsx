import { View } from 'react-native';

import { Text } from '@/components/ui';
import { useTheme } from '@/theme/ThemeProvider';

/** One line of a statement: label on the left, figure on the right. */
export function KeyValue({
  label,
  value,
  emphasis,
  indent,
  tone = 'default',
}: {
  readonly label: string;
  readonly value: string;
  readonly emphasis?: boolean;
  readonly indent?: boolean;
  readonly tone?: 'default' | 'positive' | 'negative' | 'secondary';
}) {
  const { colors, spacing } = useTheme();
  const color = tone === 'positive' ? 'positive' : tone === 'negative' ? 'negative' : tone === 'secondary' ? 'textSecondary' : 'text';
  return (
    <View
      accessible
      accessibilityLabel={`${label}: ${value}`}
      style={{
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'baseline',
        gap: spacing.md,
        paddingVertical: spacing.sm,
        paddingLeft: indent ? spacing.lg : 0,
        borderTopWidth: emphasis ? 1 : 0,
        borderTopColor: colors.border,
      }}
    >
      <Text variant={emphasis ? 'headline' : 'callout'} color={indent ? 'textSecondary' : 'text'} style={{ flex: 1 }}>
        {label}
      </Text>
      <Text variant={emphasis ? 'figureM' : 'figureS'} color={color}>
        {value}
      </Text>
    </View>
  );
}
