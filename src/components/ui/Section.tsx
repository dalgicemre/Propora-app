import type { PropsWithChildren, ReactNode } from 'react';
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';

import { Text } from './Text';

export interface SectionProps extends PropsWithChildren {
  readonly title?: string;
  readonly caption?: string;
  readonly actionLabel?: string;
  readonly onAction?: () => void;
  readonly right?: ReactNode;
  readonly style?: StyleProp<ViewStyle>;
}

/** A titled group of content with consistent vertical rhythm. */
export function Section({ title, caption, actionLabel, onAction, right, children, style }: SectionProps) {
  const { spacing } = useTheme();
  return (
    <View style={[{ marginBottom: spacing.xxl, gap: spacing.md }, style]}>
      {title ? (
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: spacing.md }}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text variant="overline" color="textSecondary" accessibilityRole="header">
              {title}
            </Text>
            {caption ? (
              <Text variant="footnote" color="textTertiary">
                {caption}
              </Text>
            ) : null}
          </View>
          {right}
          {actionLabel && onAction ? (
            <Pressable onPress={onAction} accessibilityRole="button" hitSlop={10}>
              <Text variant="subhead" color="accentText">
                {actionLabel}
              </Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
      {children}
    </View>
  );
}
