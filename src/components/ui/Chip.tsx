import * as Haptics from 'expo-haptics';
import { Pressable, View } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';

import { Icon, type IconName } from './Icon';
import { Text } from './Text';

export interface ChipProps {
  readonly label: string;
  readonly selected?: boolean;
  readonly onPress?: () => void;
  readonly icon?: IconName;
  readonly testID?: string;
}

export function Chip({ label, selected, onPress, icon, testID }: ChipProps) {
  const { colors, radii, spacing } = useTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: !!selected }}
      accessibilityLabel={label}
      onPress={() => {
        void Haptics.selectionAsync().catch(() => undefined);
        onPress?.();
      }}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.xs,
        minHeight: 40,
        paddingHorizontal: spacing.md + 2,
        borderRadius: radii.pill,
        borderWidth: 1,
        borderColor: selected ? colors.primary : colors.border,
        backgroundColor: selected ? colors.primary : colors.surface,
        opacity: pressed ? 0.85 : 1,
      })}
    >
      {icon ? <Icon name={icon} size={15} color={selected ? colors.onPrimary : colors.textSecondary} /> : null}
      <Text variant="subhead" style={{ color: selected ? colors.onPrimary : colors.text }}>
        {label}
      </Text>
    </Pressable>
  );
}

export interface ChipGroupProps<T extends string> {
  readonly options: readonly { readonly value: T; readonly label: string; readonly icon?: IconName }[];
  readonly selected: readonly T[];
  readonly onChange: (selected: T[]) => void;
  readonly multiple?: boolean;
}

export function ChipGroup<T extends string>({ options, selected, onChange, multiple = true }: ChipGroupProps<T>) {
  const { spacing } = useTheme();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
      {options.map((o) => {
        const isSelected = selected.includes(o.value);
        return (
          <Chip
            key={o.value}
            label={o.label}
            icon={o.icon}
            selected={isSelected}
            testID={`chip-${o.value}`}
            onPress={() => {
              if (!multiple) onChange([o.value]);
              else onChange(isSelected ? selected.filter((s) => s !== o.value) : [...selected, o.value]);
            }}
          />
        );
      })}
    </View>
  );
}
