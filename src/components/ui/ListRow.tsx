import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';

import { Icon, type IconName } from './Icon';
import { Text } from './Text';

export interface ListRowProps {
  readonly title: string;
  readonly subtitle?: string;
  readonly value?: string;
  readonly valueTone?: 'default' | 'positive' | 'negative' | 'secondary';
  readonly icon?: IconName;
  readonly leading?: ReactNode;
  readonly trailing?: ReactNode;
  /** Extra line under the subtitle, using the row's full text width (e.g. an amount and a badge). */
  readonly footer?: ReactNode;
  /** Spoken description of the footer, added to the row's accessibility label. */
  readonly footerLabel?: string;
  readonly onPress?: () => void;
  readonly showChevron?: boolean;
  readonly destructive?: boolean;
  readonly divider?: boolean;
  readonly testID?: string;
}

export function ListRow({
  title,
  subtitle,
  value,
  valueTone = 'default',
  icon,
  leading,
  trailing,
  footer,
  footerLabel,
  onPress,
  showChevron = !!onPress,
  destructive,
  divider = true,
  testID,
}: ListRowProps) {
  const { colors, spacing, radii } = useTheme();
  const valueColor =
    valueTone === 'positive' ? 'positive' : valueTone === 'negative' ? 'negative' : valueTone === 'secondary' ? 'textSecondary' : 'text';
  const content = (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.md,
        paddingVertical: spacing.md + 2,
        borderBottomWidth: divider ? 1 : 0,
        borderBottomColor: colors.border,
        minHeight: 52,
      }}
    >
      {leading ??
        (icon ? (
          <View
            style={{
              width: 34,
              height: 34,
              borderRadius: radii.sm + 2,
              backgroundColor: colors.surfaceMuted,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icon name={icon} size={17} color={destructive ? colors.negative : colors.accentText} />
          </View>
        ) : null)}
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="callout" color={destructive ? 'negative' : 'text'} numberOfLines={2}>
          {title}
        </Text>
        {subtitle ? (
          <Text variant="footnote" color="textSecondary" numberOfLines={2}>
            {subtitle}
          </Text>
        ) : null}
        {footer ? <View style={{ marginTop: spacing.xs }}>{footer}</View> : null}
      </View>
      {value ? (
        <Text variant="figureS" color={valueColor} numberOfLines={1} style={{ maxWidth: '45%' }}>
          {value}
        </Text>
      ) : null}
      {trailing}
      {showChevron ? <Icon name="chevronRight" size={13} color={colors.textTertiary} /> : null}
    </View>
  );
  if (!onPress) return <View testID={testID}>{content}</View>;
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[title, subtitle, value, footerLabel].filter(Boolean).join(', ')}
      style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
    >
      {content}
    </Pressable>
  );
}
