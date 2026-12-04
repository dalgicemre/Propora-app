import { Pressable, View } from 'react-native';

import { Icon, Text } from '@/components/ui';
import { useTheme } from '@/theme/ThemeProvider';

/** Small integer stepper, e.g. for comparison weights. */
export function Stepper({
  label,
  value,
  min = 0,
  max = 5,
  onChange,
  caption,
}: {
  readonly label: string;
  readonly value: number;
  readonly min?: number;
  readonly max?: number;
  readonly onChange: (value: number) => void;
  readonly caption?: string;
}) {
  const { colors, radii, spacing } = useTheme();
  const button = (delta: number, icon: 'remove' | 'add') => {
    const disabled = value + delta < min || value + delta > max;
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label} ${delta > 0 ? '+' : '−'}`}
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={() => onChange(value + delta)}
        hitSlop={6}
        style={{
          width: 36,
          height: 36,
          borderRadius: radii.pill,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: colors.surfaceMuted,
          opacity: disabled ? 0.4 : 1,
        }}
      >
        <Icon name={icon} size={16} color={colors.text} />
      </Pressable>
    );
  };
  return (
    <View
      style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 48 }}
      accessible={false}
    >
      <View style={{ flex: 1 }}>
        <Text variant="callout">{label}</Text>
        {caption ? (
          <Text variant="caption" color="textTertiary">
            {caption}
          </Text>
        ) : null}
      </View>
      {button(-1, 'remove')}
      <Text variant="figureS" style={{ minWidth: 20, textAlign: 'center' }} accessibilityLabel={`${label}: ${value}`}>
        {value}
      </Text>
      {button(1, 'add')}
    </View>
  );
}
