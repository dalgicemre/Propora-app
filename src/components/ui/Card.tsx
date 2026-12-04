import type { PropsWithChildren } from 'react';
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';

export interface CardProps extends PropsWithChildren {
  readonly style?: StyleProp<ViewStyle>;
  readonly padded?: boolean;
  readonly tone?: 'default' | 'muted' | 'inverse';
  readonly onPress?: () => void;
  readonly accessibilityLabel?: string;
  readonly testID?: string;
}

/** Flat surface with a hairline border. No drop shadows: hierarchy comes from spacing and type. */
export function Card({ children, style, padded = true, tone = 'default', onPress, accessibilityLabel, testID }: CardProps) {
  const { colors, radii, spacing, scheme } = useTheme();
  const background =
    tone === 'muted' ? colors.surfaceMuted : tone === 'inverse' ? (scheme === 'dark' ? colors.surfaceMuted : colors.primary) : colors.surface;
  const base: ViewStyle = {
    backgroundColor: background,
    borderRadius: radii.lg,
    borderWidth: tone === 'default' ? 1 : 0,
    borderColor: colors.border,
    padding: padded ? spacing.lg : 0,
    overflow: 'hidden',
  };
  if (!onPress) {
    return (
      <View style={[base, style]} testID={testID}>
        {children}
      </View>
    );
  }
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      testID={testID}
      style={({ pressed }) => [base, { opacity: pressed ? 0.85 : 1, transform: [{ scale: pressed ? 0.99 : 1 }] }, style]}
    >
      {children}
    </Pressable>
  );
}
