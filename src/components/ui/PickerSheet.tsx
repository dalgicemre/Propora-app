import { useMemo, useState } from 'react';
import { FlatList, Modal, Pressable, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTranslation } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';
import { fontFamilies } from '@/theme/tokens';

import { Icon } from './Icon';
import { Text } from './Text';

export interface PickerOption {
  readonly value: string;
  readonly label: string;
  readonly detail?: string;
  readonly leading?: string;
}

export interface SelectFieldProps {
  readonly label: string;
  readonly value: string | undefined;
  readonly options: readonly PickerOption[];
  readonly onChange: (value: string) => void;
  readonly placeholder?: string;
  readonly searchable?: boolean;
  readonly error?: string | null;
  readonly testID?: string;
}

/** A field that opens a searchable list in a sheet; suitable for countries and currencies. */
export function SelectField({ label, value, options, onChange, placeholder, searchable = true, error, testID }: SelectFieldProps) {
  const { colors, radii, spacing } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const selected = options.find((o) => o.value === value);
  const filtered = useMemo(() => {
    const q = query.trim().toLocaleLowerCase();
    if (!q) return options;
    return options.filter((o) => `${o.label} ${o.value} ${o.detail ?? ''}`.toLocaleLowerCase().includes(q));
  }, [options, query]);

  return (
    <View style={{ gap: spacing.xs }}>
      <Text variant="subhead" color="textSecondary">
        {label}
      </Text>
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${selected?.label ?? placeholder ?? ''}`}
        onPress={() => setOpen(true)}
        style={{
          minHeight: 48,
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.sm,
          paddingHorizontal: spacing.md,
          borderRadius: radii.md,
          borderWidth: 1,
          borderColor: error ? colors.negative : colors.border,
          backgroundColor: colors.surface,
        }}
      >
        {selected?.leading ? <Text>{selected.leading}</Text> : null}
        <Text style={{ flex: 1 }} color={selected ? 'text' : 'textTertiary'} numberOfLines={1}>
          {selected?.label ?? placeholder ?? t('common.select')}
        </Text>
        <Icon name="chevronDown" size={14} color={colors.textTertiary} />
      </Pressable>
      {error ? (
        <Text variant="caption" color="negative" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
      <Modal visible={open} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setOpen(false)}>
        <View style={{ flex: 1, backgroundColor: colors.background, paddingTop: spacing.lg }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.xl, marginBottom: spacing.md }}>
            <Text variant="title2" style={{ flex: 1 }}>
              {label}
            </Text>
            <Pressable onPress={() => setOpen(false)} accessibilityRole="button" accessibilityLabel={t('common.close')} hitSlop={12}>
              <Icon name="close" size={18} color={colors.textSecondary} />
            </Pressable>
          </View>
          {searchable ? (
            <View style={{ paddingHorizontal: spacing.xl, marginBottom: spacing.sm }}>
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder={t('common.search')}
                placeholderTextColor={colors.textTertiary}
                autoCorrect={false}
                accessibilityLabel={t('common.search')}
                style={{
                  minHeight: 44,
                  borderRadius: radii.md,
                  backgroundColor: colors.surfaceMuted,
                  paddingHorizontal: spacing.md,
                  color: colors.text,
                  fontFamily: fontFamilies.regular,
                  fontSize: 16,
                }}
              />
            </View>
          ) : null}
          <FlatList
            data={filtered}
            keyExtractor={(o) => o.value}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ paddingHorizontal: spacing.xl, paddingBottom: insets.bottom + spacing.xl }}
            renderItem={({ item }) => (
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: item.value === value }}
                onPress={() => {
                  onChange(item.value);
                  setOpen(false);
                  setQuery('');
                }}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: spacing.md,
                  paddingVertical: spacing.md + 2,
                  borderBottomWidth: 1,
                  borderBottomColor: colors.border,
                }}
              >
                {item.leading ? <Text>{item.leading}</Text> : null}
                <Text style={{ flex: 1 }}>{item.label}</Text>
                {item.detail ? (
                  <Text variant="footnote" color="textTertiary">
                    {item.detail}
                  </Text>
                ) : null}
                {item.value === value ? <Icon name="check" size={16} color={colors.accentText} /> : null}
              </Pressable>
            )}
          />
        </View>
      </Modal>
    </View>
  );
}
