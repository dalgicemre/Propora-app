/**
 * The saved search preferences as short chips ("Daire", "100–150 bin €",
 * "1+1 / 2+1", "Otopark tercihi"). Tapping a chip opens it to change or
 * remove; a chip the last request changed is marked until the next change.
 * The last chip opens every filter: an icon beside preferences, labelled when there are none.
 */
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { Icon, Text } from '@/components/ui';
import { preferenceChips, type Lang, type PreferenceField } from '@/features/discover/presentation';
import type { ListingFilters } from '@/features/listings/types';
import { useTranslation } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';

export function PreferenceChips({
  criteria,
  changed,
  onEdit,
}: {
  readonly criteria: ListingFilters;
  readonly changed: readonly PreferenceField[];
  onEdit(field: PreferenceField): void;
}) {
  const { t, i18n } = useTranslation();
  const { colors, radii, spacing } = useTheme();
  const lang: Lang = i18n.language === 'tr' ? 'tr' : 'en';
  const chips = preferenceChips(criteria, lang);

  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }} testID="assistant-criteria">
      {chips.map((c) => {
        const isChanged = changed.includes(c.field);
        return (
          <Pressable
            key={c.field}
            onPress={() => onEdit(c.field)}
            accessibilityRole="button"
            accessibilityLabel={isChanged ? `${c.label}. ${t('discover.changed')}` : c.label}
            accessibilityHint={t('discover.chipHint')}
            hitSlop={{ top: 4, bottom: 4 }}
            testID={`criterion-${c.field}`}
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
              minHeight: 36,
              paddingHorizontal: spacing.md,
              borderRadius: radii.pill,
              borderWidth: isChanged ? 1.5 : 1,
              borderColor: isChanged ? colors.accentText : colors.borderStrong,
              backgroundColor: isChanged ? `${colors.accent}55` : 'transparent',
              opacity: pressed ? 0.7 : 1,
            })}
          >
            {isChanged ? <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.accentText }} testID={`criterion-${c.field}-changed`} /> : null}
            <Text variant="subhead" numberOfLines={1} style={{ flexShrink: 1 }}>
              {c.label}
            </Text>
          </Pressable>
        );
      })}
      <Pressable
        onPress={() => router.push({ pathname: '/listings', params: { market: criteria.market } })}
        accessibilityRole="button"
        accessibilityLabel={t('discover.filters')}
        hitSlop={{ top: 4, bottom: 4 }}
        testID="assistant-all-filters"
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: spacing.xs,
          minHeight: 36,
          minWidth: 44,
          paddingHorizontal: chips.length ? 0 : spacing.md,
          borderRadius: radii.pill,
          backgroundColor: colors.surfaceMuted,
          opacity: pressed ? 0.7 : 1,
        })}
      >
        <Icon name="tune" size={17} color={colors.text} />
        {/* With no preferences yet, the chip says what it opens. */}
        {chips.length ? null : <Text variant="subhead">{t('discover.filters')}</Text>}
      </Pressable>
    </View>
  );
}
