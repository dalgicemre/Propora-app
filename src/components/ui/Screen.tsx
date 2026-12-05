import type { PropsWithChildren, ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View, type ScrollViewProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/theme/ThemeProvider';

import { Text } from './Text';

export interface ScreenProps extends PropsWithChildren {
  /** Large editorial title shown at the top of the content. */
  readonly title?: string;
  readonly subtitle?: string;
  readonly headerRight?: ReactNode;
  readonly scroll?: boolean;
  /** Footer pinned above the home indicator (e.g. a primary action). */
  readonly footer?: ReactNode;
  /** Set when the native navigation header is visible, so top inset is not added twice. */
  readonly underHeader?: boolean;
  readonly refreshControl?: ScrollViewProps['refreshControl'];
  readonly testID?: string;
}

/** Standard screen container: background, safe areas, keyboard handling and a readable max width. */
export function Screen({ title, subtitle, headerRight, scroll = true, footer, underHeader, refreshControl, children, testID }: ScreenProps) {
  const { colors, spacing } = useTheme();
  const insets = useSafeAreaInsets();
  const header =
    title || headerRight ? (
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginBottom: spacing.xl }}>
        <View style={{ flex: 1, gap: spacing.xs }}>
          {title ? (
            <Text variant="display" accessibilityRole="header">
              {title}
            </Text>
          ) : null}
          {subtitle ? <Text color="textSecondary">{subtitle}</Text> : null}
        </View>
        {headerRight}
      </View>
    ) : null;

  const contentStyle = {
    paddingTop: underHeader ? spacing.lg : insets.top + spacing.lg,
    paddingHorizontal: spacing.xl - 4,
    paddingBottom: footer ? spacing.xl : insets.bottom + spacing.xxxl + 40,
    width: '100%' as const,
    maxWidth: 760,
    alignSelf: 'center' as const,
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.background }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      testID={testID}
    >
      {scroll ? (
        <ScrollView
          contentContainerStyle={contentStyle}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          refreshControl={refreshControl}
          showsVerticalScrollIndicator={false}
        >
          {header}
          {children}
        </ScrollView>
      ) : (
        <View style={[{ flex: 1 }, contentStyle]}>
          {header}
          {children}
        </View>
      )}
      {footer ? (
        <View
          style={{
            paddingHorizontal: spacing.xl - 4,
            paddingTop: spacing.md,
            paddingBottom: insets.bottom + spacing.md,
            borderTopWidth: 1,
            borderTopColor: colors.border,
            backgroundColor: colors.background,
          }}
        >
          <View style={{ width: '100%', maxWidth: 760, alignSelf: 'center' }}>{footer}</View>
        </View>
      ) : null}
    </KeyboardAvoidingView>
  );
}
