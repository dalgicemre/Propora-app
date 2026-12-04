import { View, type StyleProp, type ViewStyle } from 'react-native';

import { useTranslation } from '@/i18n';
import type { Metric, MetricNote } from '@/lib/finance';
import { useTheme } from '@/theme/ThemeProvider';

import { Icon } from './Icon';
import { Text } from './Text';

export interface MetricTileProps {
  readonly label: string;
  /** Formatted value, or null when the metric is unavailable. */
  readonly value: string | null;
  readonly metric?: Metric<unknown>;
  readonly caption?: string;
  readonly tone?: 'default' | 'positive' | 'negative';
  readonly size?: 'lg' | 'md' | 'sm';
  readonly style?: StyleProp<ViewStyle>;
  readonly testID?: string;
}

/**
 * A labelled figure. When the metric is unavailable it says so and why,
 * instead of showing 0, NaN or a dash with no explanation.
 */
export function MetricTile({ label, value, metric, caption, tone = 'default', size = 'md', style, testID }: MetricTileProps) {
  const { colors, spacing } = useTheme();
  const { t } = useTranslation();
  const unavailableReason = metric && !metric.ok ? t(`unavailable.${metric.reason}`) : null;
  const notes: readonly MetricNote[] = metric && metric.ok ? (metric.notes ?? []) : [];
  const color = tone === 'positive' ? colors.positive : tone === 'negative' ? colors.negative : colors.text;
  const variant = size === 'lg' ? 'figureL' : size === 'sm' ? 'figureS' : 'figureM';

  return (
    <View
      style={[{ gap: spacing.xs }, style]}
      accessible
      accessibilityLabel={`${label}: ${value ?? `${t('common.notAvailable')}. ${unavailableReason ?? ''}`}`}
      testID={testID}
    >
      <Text variant="caption" color="textSecondary" numberOfLines={2}>
        {label}
      </Text>
      {value !== null ? (
        <Text variant={variant} style={{ color }} adjustsFontSizeToFit numberOfLines={1}>
          {value}
        </Text>
      ) : (
        <View style={{ gap: 2 }}>
          <Text variant={size === 'sm' ? 'subhead' : 'headline'} color="textTertiary">
            {t('common.notAvailable')}
          </Text>
          {unavailableReason ? (
            <Text variant="caption" color="textTertiary" numberOfLines={3}>
              {unavailableReason}
            </Text>
          ) : null}
        </View>
      )}
      {caption ? (
        <Text variant="caption" color="textTertiary" numberOfLines={2}>
          {caption}
        </Text>
      ) : null}
      {notes.map((note) => (
        <View key={note} style={{ flexDirection: 'row', gap: 4, alignItems: 'center' }}>
          <Icon name="info" size={11} color={colors.textTertiary} />
          <Text variant="caption" color="textTertiary" style={{ flex: 1 }}>
            {t(`notes.${note}`)}
          </Text>
        </View>
      ))}
    </View>
  );
}

/** Lays out metric tiles in a responsive two-column grid. */
export function MetricGrid({ children, columns = 2 }: { readonly children: React.ReactNode; readonly columns?: number }) {
  const { spacing } = useTheme();
  const items = Array.isArray(children) ? children.filter(Boolean) : [children];
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: spacing.xl, columnGap: spacing.lg }}>
      {items.map((child, i) => (
        <View key={i} style={{ width: `${100 / columns - 4}%`, flexGrow: 1 }}>
          {child}
        </View>
      ))}
    </View>
  );
}
