/**
 * One listing, built to be scanned on a phone: the photo, the total price
 * and its price per m², the district, the layout, area and floor, and one
 * detail the source states (who pays the buyer's commission, a terrace,
 * parking that comes with the flat…). When the search asks about parking,
 * the card always says what the source states, "not stated" included.
 *
 * Three actions: "İlanı aç" opens the original listing at its source (only
 * when there is one), the bookmark adds the home to Kısa listem or takes it
 * off, and "Benzerlerini bul" lists homes like it within the same search.
 * The photo and the text open the listing in the app.
 */
import { memo } from 'react';
import { Pressable, View } from 'react-native';

import { Icon, Text } from '@/components/ui';
import { areaDigits } from '@/features/listings/area';
import { caveat, cardDetail, roomLayout, type Lang } from '@/features/discover/presentation';
import { cardDetailText } from '@/features/discover/wording';
import { placeName } from '@/features/listings/places';
import { sourceName } from '@/features/listings/sourceName';
import type { Listing, ListingFilters } from '@/features/listings/types';
import { useFormat } from '@/hooks/useFormat';
import { useTranslation } from '@/i18n';
import { D } from '@/lib/finance';
import { useTheme } from '@/theme/ThemeProvider';

import { ListingPhoto } from './ListingPhoto';

export interface ListingFeedCardProps {
  readonly listing: Listing;
  /** The number the assistant knows the result by ("ikinciyi kaydet"); read out, not drawn. */
  readonly position?: number;
  /** Base of the card's test ids, e.g. "assistant-result-2". */
  readonly testID: string;
  readonly criteria: ListingFilters;
  readonly selected?: boolean;
  readonly saved: boolean;
  /** How this home differs from another (similar homes): "Aynı bina · bir kat aşağıda". */
  readonly note?: string;
  onOpen(): void;
  onOpenSource?(url: string): void;
  onToggleSave(): void;
  onSimilar?(): void;
}

/** The line under the facts that names the source and how fresh the data is. */
export function useSourceLine(listing: Listing): string {
  const { t } = useTranslation();
  const fmt = useFormat();
  const copies = listing.alsoListedAt?.length ?? 0;
  const name = [sourceName(listing.source, t), copies ? t('discover.card.alsoAt', { count: copies }) : undefined].filter(Boolean).join(' ');
  if (listing.source.fixedCopy) return t('discover.card.fixedCopy', { name, date: fmt.date(listing.source.fixedCopy.copiedOn) });
  if (listing.source.kind === 'demo') return t('discover.card.madeUp', { name });
  return t('discover.card.live', { name, date: fmt.date(listing.retrievedAt) });
}

export const ListingFeedCard = memo(function ListingFeedCard({
  listing,
  position,
  testID,
  criteria,
  selected = false,
  saved,
  note: difference,
  onOpen,
  onOpenSource,
  onToggleSave,
  onSimilar,
}: ListingFeedCardProps) {
  const { t, i18n } = useTranslation();
  const fmt = useFormat();
  const { colors, spacing, radii } = useTheme();
  const lang: Lang = i18n.language === 'tr' ? 'tr' : 'en';
  const sourceLine = useSourceLine(listing);
  const url = listing.url;

  const price = fmt.money(listing.price, listing.currency, { wholeUnits: true });
  const perSqm =
    listing.areaSqm && D(listing.areaSqm).greaterThan(0)
      ? t('discover.card.perSqm', { value: fmt.money(D(listing.price).dividedBy(listing.areaSqm).toFixed(0), listing.currency, { wholeUnits: true }) })
      : undefined;
  const floor =
    listing.floor === undefined
      ? undefined
      : listing.totalFloors
        ? t('discover.card.floorOf', { floor: listing.floor, total: listing.totalFloors })
        : t('discover.card.floor', { floor: listing.floor });
  const facts = [roomLayout(listing, lang), listing.areaSqm ? t('listings.area', { value: fmt.number(listing.areaSqm, areaDigits(listing.areaSqm)) }) : undefined, floor, listing.building].filter(Boolean);
  const detail = cardDetail(listing);
  const detailLine = detail ? cardDetailText(detail, t) : undefined;
  // What the source says about parking, whenever the search asks about it: never left out, so "not stated" is not read as yes.
  const parking = criteria.parking !== 'any' && detail?.kind !== 'parking' ? caveat(listing, criteria, undefined).parking : undefined;
  const place = [listing.neighborhood, placeName({ city: listing.city, country: listing.country }, lang, fmt.locale)].filter(Boolean).join(', ');

  return (
    <View style={{ gap: spacing.md }} testID={testID}>
      <View>
        <Pressable
          onPress={onOpen}
          accessibilityRole="button"
          accessibilityLabel={[
            position ? t('discover.card.position', { position }) : undefined,
            selected ? t('assistant.results.selected') : undefined,
            price,
            perSqm,
            place,
            ...facts,
            detailLine,
            parking ? t(`assistant.parkingStatus.${parking}`) : undefined,
            difference,
            sourceLine,
          ]
            .filter(Boolean)
            .join('. ')}
          accessibilityHint={t('discover.card.detailsHint')}
          accessibilityState={{ selected }}
          testID={`${testID}-details`}
          style={({ pressed }) => ({ gap: spacing.md, opacity: pressed ? 0.92 : 1 })}
        >
          <ListingPhoto listing={listing} testID={`${testID}-photo`} />

          <View style={{ gap: 2 }}>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: spacing.sm }}>
              <Text variant="figureL" style={{ fontSize: 25, lineHeight: 30 }} testID={`${testID}-price`}>
                {price}
              </Text>
              {perSqm ? (
                <Text variant="footnote" color="textSecondary" style={{ fontVariant: ['tabular-nums'] }} testID={`${testID}-per-sqm`}>
                  {perSqm}
                </Text>
              ) : null}
            </View>
            <Text variant="title3" numberOfLines={1} testID={`${testID}-place`}>
              {place}
            </Text>
            {facts.length ? (
              <Text variant="callout" color="textSecondary" numberOfLines={2} testID={`${testID}-facts`}>
                {facts.join(' · ')}
              </Text>
            ) : null}
          </View>
        </Pressable>

        {/* Kısa listem: on the photo, so the card keeps one row of actions. */}
        <Pressable
          onPress={onToggleSave}
          accessibilityRole="button"
          accessibilityLabel={saved ? t('discover.card.unsave') : t('discover.card.save')}
          accessibilityState={{ selected: saved }}
          hitSlop={4}
          testID={`${testID}-save`}
          style={({ pressed }) => ({
            position: 'absolute',
            top: spacing.sm,
            right: spacing.sm,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
            minHeight: 40,
            minWidth: 40,
            paddingHorizontal: saved ? spacing.md : spacing.sm + 2,
            justifyContent: 'center',
            borderRadius: radii.pill,
            backgroundColor: saved ? colors.primary : colors.background,
            opacity: pressed ? 0.85 : 1,
          })}
        >
          <Icon name={saved ? 'bookmarkFilled' : 'bookmark'} size={18} color={saved ? colors.onPrimary : colors.text} />
          {saved ? (
            <Text variant="caption" weight="semibold" style={{ color: colors.onPrimary }} accessibilityLiveRegion="polite">
              {t('discover.card.inShortlist')}
            </Text>
          ) : null}
        </Pressable>
      </View>

      {detailLine || parking || difference ? (
        <View style={{ gap: spacing.xs, paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border }}>
          {difference ? (
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.xs }} testID={`${testID}-difference`}>
              <Icon name="compare" size={15} color={colors.accentText} style={{ marginTop: 2 }} />
              <Text variant="subhead" weight="semibold" style={{ flex: 1, color: colors.accentText }}>
                {difference}
              </Text>
            </View>
          ) : null}
          {detailLine ? (
            <Text variant="footnote" testID={`${testID}-detail`}>
              {detailLine}
            </Text>
          ) : null}
          {parking ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }} testID={`${testID}-parking`}>
              <Icon name="parking" size={14} color={colors.textSecondary} />
              <Text variant="footnote" color="textSecondary">
                {t(`assistant.parkingStatus.${parking}`)}
              </Text>
            </View>
          ) : null}
        </View>
      ) : null}

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm }}>
        {url && onOpenSource ? (
          <Pressable
            onPress={() => onOpenSource(url)}
            accessibilityRole="link"
            accessibilityLabel={t('discover.card.openSource')}
            accessibilityHint={t('discover.card.openSourceHint', { name: sourceName(listing.source, t) })}
            testID={`${testID}-source-link`}
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
              minHeight: 44,
              paddingHorizontal: spacing.lg,
              borderRadius: radii.sm,
              backgroundColor: colors.primary,
              opacity: pressed ? 0.85 : 1,
            })}
          >
            <Text variant="subhead" weight="semibold" style={{ color: colors.onPrimary }}>
              {t('discover.card.openSource')}
            </Text>
            <Icon name="external" size={15} color={colors.onPrimary} />
          </Pressable>
        ) : null}
        {onSimilar ? (
          <Pressable
            onPress={onSimilar}
            accessibilityRole="button"
            accessibilityLabel={t('discover.card.similar')}
            accessibilityHint={t('discover.card.similarHint')}
            testID={`${testID}-similar`}
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
              minHeight: 44,
              paddingHorizontal: spacing.md,
              borderRadius: radii.sm,
              borderWidth: 1,
              borderColor: colors.outline,
              backgroundColor: pressed ? colors.surfaceMuted : 'transparent',
            })}
          >
            <Icon name="similar" size={15} color={colors.text} />
            <Text variant="subhead" weight="semibold">
              {t('discover.card.similar')}
            </Text>
          </Pressable>
        ) : null}
      </View>

      <Text variant="caption" color="textSecondary" numberOfLines={2} testID={`${testID}-source`}>
        {url ? sourceLine : `${sourceLine} · ${t('discover.card.noSourceLink')}`}
      </Text>
    </View>
  );
});
