/**
 * The search as chips, each one tap from changing. The max budget and the
 * room count are always there, set or not; the other criteria appear when
 * they are set; "Filtreler" opens the rest.
 *
 * A limit and a preference look different: a limit ("150 bin €’ya kadar",
 * "Otopark şart") has a solid edge, because listings outside it are not
 * shown; a preference ("Tercihen otoparklı") has a dashed edge, because it
 * only puts some listings first. The words say it too, for screen readers.
 * A chip the last request changed is marked until the next change.
 */
import { Pressable, View } from 'react-native';

import { Icon, Text } from '@/components/ui';
import { preferenceChips, type ChipStrength, type Lang, type PreferenceChip, type PreferenceField } from '@/features/discover/presentation';
import type { ListingFilters } from '@/features/listings/types';
import { useTranslation } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';

export type CriteriaEditor = PreferenceField | 'all';

/** The criteria "Filtreler" holds: everything but the budget and the rooms. */
const SECONDARY: readonly PreferenceField[] = ['propertyType', 'purpose', 'parking', 'sort'];

function Chip({
  chip,
  unset,
  changed,
  onPress,
}: {
  readonly chip: PreferenceChip;
  readonly unset?: boolean;
  readonly changed: boolean;
  onPress(): void;
}) {
  const { t } = useTranslation();
  const { colors, radii, spacing } = useTheme();
  const spoken: Record<ChipStrength, string> = {
    limit: t('discover.criteria.limit', { label: chip.label }),
    preference: t('discover.criteria.preference', { label: chip.label }),
    context: chip.label,
  };
  const label = unset ? t('discover.criteria.unset', { label: chip.label }) : spoken[chip.strength];
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={changed ? `${label}. ${t('discover.changed')}` : label}
      accessibilityHint={t('discover.chipHint')}
      hitSlop={{ top: 4, bottom: 4 }}
      testID={`criterion-${chip.field}`}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        minHeight: 38,
        paddingLeft: spacing.md,
        paddingRight: chip.strength === 'limit' ? spacing.sm + 2 : spacing.md,
        borderRadius: radii.sm,
        borderWidth: changed ? 1.5 : 1,
        borderStyle: chip.strength === 'preference' ? 'dashed' : 'solid',
        borderColor: changed ? colors.accentText : chip.strength === 'context' ? colors.borderStrong : colors.outline,
        backgroundColor: pressed ? colors.surfaceMuted : unset ? 'transparent' : colors.surface,
      })}
    >
      {changed ? <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.accentText }} testID={`criterion-${chip.field}-changed`} /> : null}
      <Text variant="subhead" weight={unset ? 'regular' : 'medium'} color={unset ? 'textSecondary' : 'text'} numberOfLines={1} style={{ flexShrink: 1 }}>
        {chip.label}
      </Text>
      {chip.strength === 'limit' ? <Icon name="chevronDown" size={16} color={colors.textSecondary} /> : null}
    </Pressable>
  );
}

export function PreferenceChips({
  criteria,
  changed,
  onEdit,
}: {
  readonly criteria: ListingFilters;
  readonly changed: readonly PreferenceField[];
  onEdit(editor: CriteriaEditor): void;
}) {
  const { t, i18n } = useTranslation();
  const { colors, radii, spacing } = useTheme();
  const lang: Lang = i18n.language === 'tr' ? 'tr' : 'en';
  const chips = preferenceChips(criteria, lang);
  const price = chips.find((c) => c.field === 'price');
  const rooms = chips.find((c) => c.field === 'bedrooms');
  // The type is in the heading ("Sofya’da satılık daireler") and under Filtreler.
  const secondary = chips.filter((c) => SECONDARY.includes(c.field) && c.field !== 'propertyType');
  const active = chips.filter((c) => SECONDARY.includes(c.field)).length;

  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }} testID="assistant-criteria">
      <Chip
        chip={price ?? { field: 'price', label: t('discover.criteria.budget'), strength: 'limit' }}
        unset={!price}
        changed={changed.includes('price')}
        onPress={() => onEdit('price')}
      />
      <Chip
        chip={rooms ?? { field: 'bedrooms', label: t('discover.criteria.rooms'), strength: 'limit' }}
        unset={!rooms}
        changed={changed.includes('bedrooms')}
        onPress={() => onEdit('bedrooms')}
      />
      {secondary.map((c) => (
        <Chip key={c.field} chip={c} changed={changed.includes(c.field)} onPress={() => onEdit(c.field)} />
      ))}
      <Pressable
        onPress={() => onEdit('all')}
        accessibilityRole="button"
        accessibilityLabel={active ? t('discover.filtersCount', { count: active }) : t('discover.filters')}
        hitSlop={{ top: 4, bottom: 4 }}
        testID="assistant-all-filters"
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          gap: 6,
          minHeight: 38,
          paddingHorizontal: spacing.md,
          borderRadius: radii.sm,
          backgroundColor: pressed ? colors.border : colors.surfaceMuted,
        })}
      >
        <Icon name="tune" size={16} color={colors.text} />
        <Text variant="subhead" weight="medium">
          {t('discover.filters')}
        </Text>
        {active ? (
          <View style={{ minWidth: 18, height: 18, paddingHorizontal: 4, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary }}>
            <Text variant="caption" weight="semibold" style={{ color: colors.onPrimary, fontSize: 11, lineHeight: 14 }}>
              {active}
            </Text>
          </View>
        ) : null}
      </Pressable>
    </View>
  );
}
