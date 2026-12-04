import { useState, type PropsWithChildren } from 'react';
import { Pressable, View } from 'react-native';

import { Icon, Text } from '@/components/ui';
import { useTheme } from '@/theme/ThemeProvider';

/** Progressive disclosure: advanced inputs stay out of the way until asked for. */
export function Collapsible({
  title,
  subtitle,
  initiallyOpen = false,
  children,
  testID,
}: PropsWithChildren<{ readonly title: string; readonly subtitle?: string; readonly initiallyOpen?: boolean; readonly testID?: string }>) {
  const [open, setOpen] = useState(initiallyOpen);
  const { colors, spacing } = useTheme();
  return (
    <View style={{ borderTopWidth: 1, borderTopColor: colors.border }}>
      <Pressable
        onPress={() => setOpen((o) => !o)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        testID={testID}
        style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.lg, gap: spacing.md }}
      >
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="headline">{title}</Text>
          {subtitle ? (
            <Text variant="footnote" color="textSecondary">
              {subtitle}
            </Text>
          ) : null}
        </View>
        <Icon name={open ? 'chevronUp' : 'chevronDown'} size={16} color={colors.textSecondary} />
      </Pressable>
      {open ? <View style={{ gap: spacing.lg, paddingBottom: spacing.xl }}>{children}</View> : null}
    </View>
  );
}
