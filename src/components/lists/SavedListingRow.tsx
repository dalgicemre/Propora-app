import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { Badge, Button, Text } from '@/components/ui';
import type { SavedListing } from '@/features/listings/saved';
import { askingPriceText } from '@/features/listings/priceText';
import { useFormat } from '@/hooks/useFormat';
import { useTranslation } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';

/** A listing the user saved, as it was when saved: title, place, asking price and source. */
export function SavedListingRow({ item, divider, onRemove }: { readonly item: SavedListing; readonly divider: boolean; onRemove(): void }) {
  const { t } = useTranslation();
  const fmt = useFormat();
  const { colors, spacing } = useTheme();
  const price = askingPriceText(item, fmt, t);
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.sm,
        paddingVertical: spacing.md,
        borderBottomWidth: divider ? 1 : 0,
        borderBottomColor: colors.border,
      }}
      testID={`saved-listing-${item.listingId}`}
    >
      <Pressable
        style={{ flex: 1, gap: 2 }}
        accessibilityRole="button"
        accessibilityLabel={[item.kind === 'demo' ? t('listings.demoBadge') : undefined, item.title, item.neighborhood, price]
          .filter(Boolean)
          .join('. ')}
        onPress={() => router.push({ pathname: '/listings/[id]', params: { id: item.listingId } })}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' }}>
          <Text variant="figureS">{price}</Text>
          {item.kind === 'demo' ? <Badge label={t('listings.demoBadge')} tone="warning" /> : null}
        </View>
        <Text variant="subhead" numberOfLines={2}>
          {item.title}
        </Text>
        <Text variant="caption" color="textTertiary">
          {[item.neighborhood, item.sourceName, t('saved.savedOn', { date: fmt.date(item.savedAt) })].filter(Boolean).join(' · ')}
        </Text>
      </Pressable>
      <Button label={t('saved.remove')} variant="ghost" size="sm" onPress={onRemove} testID={`saved-listing-remove-${item.listingId}`} />
    </View>
  );
}
