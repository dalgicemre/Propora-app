/**
 * The search as the app understood it, one chip per criterion. Tapping a
 * chip opens the full filters to change it; × removes it. City and "for
 * sale" are fixed for the pilot and cannot be removed.
 */
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { Icon, Text } from '@/components/ui';
import { criteriaChips, withoutChip, type CriteriaChip } from '@/features/assistant/reply';
import { useListingSearchStore } from '@/features/listings/store';
import type { ListingFilters } from '@/features/listings/types';
import { useFormat } from '@/hooks/useFormat';
import { useTranslation } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';

export function CriteriaChips({ criteria }: { readonly criteria: ListingFilters }) {
  const { t } = useTranslation();
  const fmt = useFormat();
  const { spacing } = useTheme();
  const chips = criteriaChips(criteria, t, fmt);
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }} testID="assistant-criteria">
      {chips.map((c) => (
        <CriterionChip
          key={c.field}
          chip={c}
          onOpen={() => router.push({ pathname: '/listings', params: { market: criteria.market } })}
          onRemove={() => useListingSearchStore.setState((s) => ({ filters: withoutChip(s.filters, c.field) }))}
        />
      ))}
    </View>
  );
}

function CriterionChip({ chip, onOpen, onRemove }: { readonly chip: CriteriaChip; onOpen(): void; onRemove(): void }) {
  const { t } = useTranslation();
  const { colors, radii, spacing } = useTheme();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        minHeight: 40,
        borderRadius: radii.pill,
        borderWidth: 1,
        borderColor: colors.accent,
        backgroundColor: colors.surface,
        overflow: 'hidden',
      }}
      testID={`criterion-${chip.field}`}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={chip.label}
        accessibilityHint={t('assistant.criteriaHint')}
        onPress={onOpen}
        style={({ pressed }) => ({
          paddingLeft: spacing.md,
          paddingRight: chip.removable ? spacing.xs : spacing.md,
          minHeight: 40,
          justifyContent: 'center',
          opacity: pressed ? 0.7 : 1,
          flexShrink: 1,
        })}
      >
        <Text variant="subhead">{chip.label}</Text>
      </Pressable>
      {chip.removable ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('assistant.chip.remove', { label: chip.label })}
          onPress={onRemove}
          hitSlop={4}
          testID={`criterion-${chip.field}-remove`}
          style={({ pressed }) => ({
            width: 36,
            minHeight: 40,
            alignItems: 'center',
            justifyContent: 'center',
            opacity: pressed ? 0.6 : 1,
          })}
        >
          <Icon name="close" size={14} color={colors.textSecondary} />
        </Pressable>
      ) : null}
    </View>
  );
}
