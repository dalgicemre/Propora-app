import { Image } from 'expo-image';
import { View } from 'react-native';

import { Badge, Card, Icon, Text, type IconName } from '@/components/ui';
import { areaDigits } from '@/features/listings/area';
import { pricePerSqm } from '@/features/listings/filter';
import { photoFit, photoSource } from '@/features/listings/photo';
import { useMetroLabel } from '@/features/listings/metro/useMetroLabel';
import type { Listing } from '@/features/listings/types';
import { askingPriceText } from '@/features/listings/priceText';
import { useFormat } from '@/hooks/useFormat';
import { useTranslation } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';

/** Short facts about a listing (area, bedrooms, parking), as the listing states them. */
export function useListingFacts(listing: Listing): { icon: IconName; label: string }[] {
  const { t } = useTranslation();
  const fmt = useFormat();
  const metro = useMetroLabel(listing);
  const facts: { icon: IconName; label: string }[] = [];
  if (listing.areaSqm) facts.push({ icon: 'area', label: t('listings.area', { value: fmt.number(listing.areaSqm, areaDigits(listing.areaSqm)) }) });
  if (listing.bedrooms !== undefined) {
    facts.push({
      icon: 'bed',
      label: listing.bedrooms === 0 ? t('listings.studio') : t('listings.bedroomsCount', { count: listing.bedrooms }),
    });
  }
  if (listing.propertyType !== 'land') facts.push({ icon: 'parking', label: t(`listings.parkingInfo.${listing.parking}`) });
  if (metro) facts.push({ icon: 'metro', label: metro });
  return facts;
}

/** One property for sale in search results: photo, asking price, location, size, parking and source. */
export function ListingCard({ listing, onPress }: { readonly listing: Listing; readonly onPress: () => void }) {
  const { t } = useTranslation();
  const fmt = useFormat();
  const { colors, spacing } = useTheme();
  const facts = useListingFacts(listing);
  const price = askingPriceText(listing, fmt, t);
  const perSqm = pricePerSqm(listing);
  const location = [listing.neighborhood, listing.city].filter(Boolean).join(', ');
  const photo = listing.photos[0];
  const demo = listing.source.kind === 'demo';

  return (
    <Card
      padded={false}
      onPress={onPress}
      testID={`listing-${listing.externalId}`}
      accessibilityLabel={[
        demo ? t('listings.demoBadge') : undefined,
        listing.title,
        `${t('listings.askingPrice')} ${price}`,
        location,
        ...facts.map((f) => f.label),
        t('listings.source', { name: listing.source.name }),
      ]
        .filter(Boolean)
        .join('. ')}
      style={{ overflow: 'hidden' }}
    >
      {photo ? (
        <Image
          source={photoSource(photo)}
          recyclingKey={listing.id}
          contentFit={photoFit(photo)}
          transition={150}
          accessibilityLabel={listing.title}
          style={{ width: '100%', aspectRatio: 16 / 9, backgroundColor: colors.surfaceMuted }}
          testID="listing-photo"
        />
      ) : (
        <View
          style={{
            height: 72,
            backgroundColor: colors.surfaceMuted,
            alignItems: 'center',
            justifyContent: 'center',
            flexDirection: 'row',
            gap: spacing.sm,
          }}
          testID="listing-no-photo"
        >
          <Icon name="photo" size={18} color={colors.textTertiary} />
          <Text variant="caption" color="textTertiary">
            {t('listings.noPhoto')}
          </Text>
        </View>
      )}
      <View style={{ padding: spacing.lg, gap: spacing.xs }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm }}>
          <Text variant="figureM" style={{ flexShrink: 1 }}>
            {price}
          </Text>
          {demo ? <Badge label={t('listings.demoBadge')} tone="warning" /> : null}
        </View>
        {perSqm && listing.currency ? (
          <Text variant="caption" color="textSecondary">
            {t('listings.pricePerSqm', { value: fmt.money(perSqm, listing.currency, { wholeUnits: true }) })}
          </Text>
        ) : null}
        <Text variant="headline" numberOfLines={2}>
          {listing.title}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
          <Icon name="location" size={14} color={colors.textSecondary} />
          <Text variant="footnote" color="textSecondary" numberOfLines={1} style={{ flex: 1 }}>
            {location}
          </Text>
        </View>
        {listing.roomDescription ? (
          <Text variant="caption" color="textTertiary">
            {t('listings.roomsSource', { text: listing.roomDescription })}
          </Text>
        ) : null}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md, marginTop: spacing.xs }}>
          {facts.map((f) => (
            <View key={f.icon} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
              <Icon name={f.icon} size={14} color={colors.textSecondary} />
              <Text variant="footnote">{f.label}</Text>
            </View>
          ))}
        </View>
        <View
          style={{
            marginTop: spacing.sm,
            paddingTop: spacing.sm,
            borderTopWidth: 1,
            borderTopColor: colors.border,
          }}
        >
          <Text variant="caption" color="textTertiary" numberOfLines={1}>
            {t('listings.source', { name: listing.source.name })}
          </Text>
        </View>
      </View>
    </Card>
  );
}
