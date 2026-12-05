/**
 * One numbered result in the assistant's list. The number is the position
 * the user can refer to ("the second one"). Parking and metro distance are
 * shown as the data says: confirmed, none, or not stated; a distance only
 * where the listing gives a location.
 */
import { View } from 'react-native';

import { Badge, Card, Icon, Text, type BadgeTone } from '@/components/ui';
import { parkingStatus, type ParkingStatus } from '@/features/listings/filter';
import { nearestMetro } from '@/features/listings/metro/distance';
import type { Listing } from '@/features/listings/types';
import { useFormat, type Formatters } from '@/hooks/useFormat';
import { useTranslation } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';

export const PARKING_TONE: Readonly<Record<ParkingStatus, BadgeTone>> = { confirmed: 'positive', none: 'negative', unknown: 'neutral' };

export function distanceLabel(meters: number, fmt: Formatters): string {
  return meters >= 1000 ? `${fmt.number(meters / 1000, 1)} km` : `${fmt.number(meters)} m`;
}

/** "≈ 360 m to Musagenitsa metro", or that the distance is unknown. */
export function useMetroLabel(listing: Listing): string {
  const { t } = useTranslation();
  const fmt = useFormat();
  const metro = nearestMetro(listing);
  if (!metro) return t('assistant.metro.unknown');
  const values = { distance: distanceLabel(metro.meters, fmt), station: metro.station.name };
  return metro.approximate ? t('assistant.metro.approx', values) : t('assistant.metro.distance', values);
}

export function ResultRow({
  listing,
  position,
  selected,
  onPress,
}: {
  readonly listing: Listing;
  readonly position: number;
  readonly selected: boolean;
  onPress(): void;
}) {
  const { t } = useTranslation();
  const fmt = useFormat();
  const { colors, spacing, radii } = useTheme();
  const parking = parkingStatus(listing);
  const metroLabel = useMetroLabel(listing);
  const hasMetro = !!nearestMetro(listing);
  const price = fmt.money(listing.price, listing.currency, { wholeUnits: true });
  const size = [
    listing.areaSqm ? t('listings.area', { value: fmt.number(listing.areaSqm) }) : undefined,
    listing.bedrooms === undefined
      ? undefined
      : listing.bedrooms === 0
        ? t('listings.studio')
        : t('listings.bedroomsCount', { count: listing.bedrooms }),
  ]
    .filter(Boolean)
    .join(' · ');
  const demo = listing.source.kind === 'demo';

  return (
    <Card
      onPress={onPress}
      testID={`assistant-result-${position}`}
      accessibilityLabel={[
        t('assistant.results.position', { position }),
        selected ? t('assistant.results.selected') : undefined,
        demo ? t('listings.demoBadge') : undefined,
        price,
        listing.title,
        listing.neighborhood,
        size,
        t(`assistant.parkingStatus.${parking}`),
        metroLabel,
      ]
        .filter(Boolean)
        .join('. ')}
      style={selected ? { borderColor: colors.accent, borderWidth: 2 } : undefined}
    >
      <View style={{ flexDirection: 'row', gap: spacing.md }}>
        <View
          style={{
            minWidth: 36,
            height: 36,
            paddingHorizontal: spacing.xs,
            borderRadius: radii.md,
            backgroundColor: selected ? colors.accent : colors.surfaceMuted,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Text variant="headline" style={{ color: selected ? colors.onPrimary : colors.text }}>
            {t('assistant.results.position', { position })}
          </Text>
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' }}>
            <Text variant="figureS">{price}</Text>
            {demo ? <Badge label={t('listings.demoBadge')} tone="warning" /> : null}
            {selected ? <Badge label={t('assistant.results.selected')} tone="accent" /> : null}
          </View>
          <Text variant="subhead" numberOfLines={2}>
            {listing.title}
          </Text>
          <Text variant="footnote" color="textSecondary" numberOfLines={1}>
            {[listing.neighborhood, size].filter(Boolean).join(' · ')}
          </Text>
          {listing.roomDescription ? (
            <Text variant="caption" color="textTertiary">
              {t('listings.roomsSource', { text: listing.roomDescription })}
            </Text>
          ) : null}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm, marginTop: spacing.xs }}>
            <Badge label={t(`assistant.parkingStatus.${parking}`)} tone={PARKING_TONE[parking]} />
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
              <Icon name="metro" size={13} color={hasMetro ? colors.textSecondary : colors.textTertiary} />
              <Text variant="caption" color={hasMetro ? 'textSecondary' : 'textTertiary'}>
                {metroLabel}
              </Text>
            </View>
          </View>
        </View>
      </View>
    </Card>
  );
}
