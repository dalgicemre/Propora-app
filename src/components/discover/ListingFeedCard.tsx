/**
 * One listing on Discover, built to be scanned: the photo, the asking price,
 * the neighbourhood, the layout and area, and one factual reason it fits the
 * preferences. The result number is the position the user can refer to
 * ("ikinciyi kaydet").
 */
import type { TFunction } from 'i18next';
import { memo } from 'react';
import { Pressable, View } from 'react-native';

import { Icon, Text } from '@/components/ui';
import { caveat, matchReason, roomLayout, type Lang, type MatchReason } from '@/features/discover/presentation';
import { distanceLabel } from '@/features/listings/metro/useMetroLabel';
import type { Listing, ListingFilters } from '@/features/listings/types';
import { useFormat, type Formatters } from '@/hooks/useFormat';
import { useTranslation } from '@/i18n';
import { D } from '@/lib/finance';
import { useTheme } from '@/theme/ThemeProvider';

import { ListingPhoto } from './ListingPhoto';

export interface ListingFeedCardProps {
  readonly listing: Listing;
  readonly position: number;
  readonly criteria: ListingFilters;
  readonly selected: boolean;
  readonly saved: boolean;
  onOpen(): void;
  onToggleSave(): void;
}

function reasonText(r: MatchReason, t: TFunction, fmt: Formatters, lang: Lang): string {
  switch (r.kind) {
    case 'parking':
      return t(`discover.reason.${r.parking}`);
    case 'metro': {
      const values = { distance: distanceLabel(r.metro.meters, fmt), station: r.metro.station.name };
      return r.metro.approximate ? t('assistant.metro.approx', values) : t('assistant.metro.distance', values);
    }
    case 'under_budget':
      return t('discover.reason.under_budget', { amount: fmt.money(r.headroom, r.currency, { wholeUnits: true }) });
    case 'layout':
      return t('discover.reason.layout', { layout: roomLayout({ bedrooms: r.bedrooms } as Listing, lang) ?? '' });
    default:
      return t(`discover.reason.${r.kind}`);
  }
}

export const ListingFeedCard = memo(function ListingFeedCard({
  listing,
  position,
  criteria,
  selected,
  saved,
  onOpen,
  onToggleSave,
}: ListingFeedCardProps) {
  const { t, i18n } = useTranslation();
  const fmt = useFormat();
  const { colors, spacing, radii } = useTheme();
  const lang: Lang = i18n.language === 'tr' ? 'tr' : 'en';
  const demo = listing.source.kind === 'demo';

  const price = fmt.money(listing.price, listing.currency, { wholeUnits: true });
  const perSqm =
    listing.areaSqm && D(listing.areaSqm).greaterThan(0)
      ? t('discover.card.perSqm', { value: fmt.money(D(listing.price).dividedBy(listing.areaSqm).toFixed(0), listing.currency, { wholeUnits: true }) })
      : undefined;
  const layout = roomLayout(listing, lang);
  const facts = [
    layout,
    listing.areaSqm ? t('listings.area', { value: fmt.number(listing.areaSqm) }) : undefined,
    listing.floor !== undefined && listing.totalFloors ? t('discover.card.floor', { floor: listing.floor, total: listing.totalFloors }) : undefined,
  ].filter(Boolean);
  const reason = matchReason(listing, criteria);
  const reasonLine = reason ? reasonText(reason, t, fmt, lang) : undefined;
  const note = caveat(listing, criteria, reason);
  const place = listing.neighborhood ?? t(`markets.${listing.market as 'sofia'}`);

  return (
    <Pressable
      onPress={onOpen}
      accessibilityRole="button"
      accessibilityLabel={[
        t('discover.card.position', { position }),
        selected ? t('assistant.results.selected') : undefined,
        demo ? t('listings.demoBadge') : t('listings.source', { name: listing.source.name }),
        price,
        place,
        ...facts,
        listing.roomDescription ? t('discover.card.sourceWords', { text: listing.roomDescription }) : undefined,
        reasonLine,
        note.parking ? t(`assistant.parkingStatus.${note.parking}`) : undefined,
        note.metroUnknown ? t('assistant.metro.unknown') : undefined,
      ]
        .filter(Boolean)
        .join('. ')}
      accessibilityState={{ selected }}
      testID={`assistant-result-${position}`}
      style={({ pressed }) => ({ gap: spacing.md, opacity: pressed ? 0.9 : 1 })}
    >
      <ListingPhoto
        listing={listing}
        overlay={
          <>
            <View style={{ position: 'absolute', top: spacing.md, left: spacing.md, flexDirection: 'row', gap: spacing.xs }}>
              <View
                style={{
                  minWidth: 28,
                  height: 28,
                  paddingHorizontal: spacing.sm,
                  borderRadius: radii.pill,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: selected ? colors.primary : colors.background,
                }}
              >
                <Text variant="caption" weight="semibold" style={{ color: selected ? colors.onPrimary : colors.text }}>
                  {position}
                </Text>
              </View>
              {demo ? (
                <View
                  style={{ height: 28, paddingHorizontal: spacing.sm, borderRadius: radii.pill, justifyContent: 'center', backgroundColor: colors.background }}
                  testID={`assistant-result-${position}-sample`}
                >
                  <Text variant="caption" color="textSecondary">
                    {t('discover.card.sample')}
                  </Text>
                </View>
              ) : null}
            </View>
            <Pressable
              onPress={onToggleSave}
              accessibilityRole="button"
              accessibilityLabel={saved ? t('discover.card.saved') : t('discover.card.save')}
              accessibilityState={{ selected: saved }}
              hitSlop={6}
              testID={`assistant-result-${position}-save`}
              style={({ pressed }) => ({
                position: 'absolute',
                top: spacing.sm,
                right: spacing.sm,
                width: 40,
                height: 40,
                borderRadius: radii.pill,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: colors.background,
                opacity: pressed ? 0.8 : 1,
              })}
            >
              <Icon name={saved ? 'bookmarkFilled' : 'bookmark'} size={18} color={saved ? colors.accentText : colors.text} />
            </Pressable>
          </>
        }
      />

      <View style={{ gap: 3 }}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: spacing.sm }}>
          <Text variant="figureL" style={{ fontSize: 24, lineHeight: 30 }} testID={`assistant-result-${position}-price`}>
            {price}
          </Text>
          {perSqm ? (
            <Text variant="footnote" color="textSecondary" style={{ fontVariant: ['tabular-nums'] }}>
              {perSqm}
            </Text>
          ) : null}
        </View>
        <Text variant="headline" weight="medium" style={{ fontSize: 17 }} numberOfLines={1}>
          {place}
        </Text>
        <Text variant="footnote" color="textSecondary" numberOfLines={2}>
          {facts.join(' · ')}
          {listing.roomDescription ? <Text variant="footnote" color="textTertiary">{` · ${t('discover.card.sourceWords', { text: listing.roomDescription })}`}</Text> : null}
        </Text>
        {reasonLine ? (
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.xs, marginTop: 3 }} testID={`assistant-result-${position}-reason`}>
            <Icon name="check" size={15} color={colors.accentText} style={{ marginTop: 1 }} />
            <Text variant="footnote" style={{ flex: 1 }}>
              {reasonLine}
            </Text>
          </View>
        ) : null}
        {note.parking ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }} testID={`assistant-result-${position}-parking`}>
            <Icon name="parking" size={14} color={colors.textTertiary} />
            <Text variant="footnote" color="textSecondary">
              {t(`assistant.parkingStatus.${note.parking}`)}
            </Text>
          </View>
        ) : null}
        {note.metroUnknown ? (
          <Text variant="footnote" color="textTertiary">
            {t('assistant.metro.unknown')}
          </Text>
        ) : null}
        {demo ? null : (
          <Text variant="caption" color="textTertiary" testID={`assistant-result-${position}-source`}>
            {t('discover.live.source', { name: listing.source.name, date: fmt.date(listing.retrievedAt) })}
          </Text>
        )}
      </View>
    </Pressable>
  );
});
