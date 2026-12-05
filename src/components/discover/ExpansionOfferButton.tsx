/**
 * The one widening offered when a search runs out, with how many homes it
 * adds: "Üst sınırı 165.000 € yap · +4 ev". The search changes only on tap.
 */
import { Pressable, View } from 'react-native';

import { Icon, Text } from '@/components/ui';
import { applySearch } from '@/features/discover/applySearch';
import type { ExpansionOffer } from '@/features/discover/expansion';
import type { Lang } from '@/features/discover/presentation';
import { expansionLabel } from '@/features/discover/wording';
import { useFormat } from '@/hooks/useFormat';
import { useTranslation } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';

export function ExpansionOfferButton({ offer, testID, onApplied }: { readonly offer: ExpansionOffer; readonly testID: string; onApplied?(): void }) {
  const { t, i18n } = useTranslation();
  const fmt = useFormat();
  const { colors, spacing, radii } = useTheme();
  const lang: Lang = i18n.language === 'tr' ? 'tr' : 'en';
  const label = expansionLabel(offer, t, fmt, lang);
  const adds = t('discover.expand.adds', { count: offer.count });
  return (
    <Pressable
      onPress={() => {
        applySearch(offer.filters, 'expansion');
        onApplied?.();
      }}
      accessibilityRole="button"
      accessibilityLabel={`${label}, ${adds}`}
      testID={testID}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.sm,
        minHeight: 48,
        paddingHorizontal: spacing.lg,
        borderRadius: radii.pill,
        backgroundColor: pressed ? colors.surfaceMuted : colors.surface,
        borderWidth: 1,
        borderColor: colors.accent,
        alignSelf: 'flex-start',
      })}
    >
      <Icon name="add" size={16} color={colors.accentText} />
      <Text variant="subhead" weight="semibold" style={{ color: colors.accentText }}>
        {label}
      </Text>
      <View style={{ paddingHorizontal: spacing.sm, paddingVertical: 2, borderRadius: radii.pill, backgroundColor: colors.surfaceMuted }}>
        <Text variant="caption" weight="semibold">
          {adds}
        </Text>
      </View>
    </Pressable>
  );
}
