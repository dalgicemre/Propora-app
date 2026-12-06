/**
 * One listing, built to be scanned on a phone. A card shows only what the
 * source supplies and its terms allow, in one of three shapes (terms.ts):
 *
 * - rich: the photo, the total price and its price per m², the district, the
 *   layout, area and floor, and one detail the source states;
 * - text: no photo, so no empty picture frame either. The same words set on
 *   a quiet panel, with a note that the photos are at the source (or that
 *   there are none);
 * - link: a title, the place and the link, for a result that can only be
 *   linked to. The card says where the price and details are; it never fills
 *   them in. Tapping it opens the source.
 *
 * Every shape names the source and the site the link goes to, and offers
 * "Orijinal ilanı aç" whenever there is an original listing. The bookmark adds the
 * home to Kısa listem; "Benzerlerini bul" appears when there is something
 * to compare on (a price or a size). Rooms, floor area and parking are always
 * there: what the source states, or plainly that it does not state it. A
 * public auction says so, with its bidding dates, and the source line says
 * when the source was last checked.
 */
import type { TFunction } from 'i18next';
import { memo, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { Icon, Text } from '@/components/ui';
import { cardDetail, roomLayout, type Lang } from '@/features/discover/presentation';
import { cardDetailText } from '@/features/discover/wording';
import { areaDigits } from '@/features/listings/area';
import { parkingStatus, pricePerSqm } from '@/features/listings/filter';
import { placeName } from '@/features/listings/places';
import { askingPriceText } from '@/features/listings/priceText';
import { sourceName } from '@/features/listings/sourceName';
import { linkDomain, listingShape, type ListingShape } from '@/features/listings/terms';
import type { Listing, ListingFilters } from '@/features/listings/types';
import { useFormat } from '@/hooks/useFormat';
import { useTranslation } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';

import { ListingPhoto } from './ListingPhoto';

export interface ListingFeedCardProps {
  readonly listing: Listing;
  /** The number the assistant knows the result by ("ikinciyi kaydet"); read out, not drawn. */
  readonly position?: number;
  /** Base of the card's test ids, e.g. "assistant-result-2". */
  readonly testID: string;
  /** The search the card is listed in. */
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

/** The line that names the source, the site its link goes to, and how fresh the data is. */
export function useSourceLine(listing: Listing): string {
  const { t } = useTranslation();
  const fmt = useFormat();
  const copies = listing.alsoListedAt?.length ?? 0;
  const name = [
    [sourceName(listing.source, t), linkDomain(listing.url)].filter(Boolean).join(' · '),
    copies ? t('discover.card.alsoAt', { count: copies }) : undefined,
  ]
    .filter(Boolean)
    .join(' ');
  if (listing.source.fixedCopy) return t('discover.card.fixedCopy', { name, date: fmt.date(listing.source.fixedCopy.copiedOn) });
  if (listing.source.kind === 'demo') return t('discover.card.madeUp', { name });
  // When the source was last checked successfully for this listing: the server's read, never the time on screen.
  return t('discover.card.live', { name, date: fmt.dateTime(listing.retrievedAt) });
}

/** What the card cannot show, said plainly: the photos (and details) are at the source, or there are none. */
function absenceNote(listing: Listing, shape: ListingShape, t: TFunction): string | undefined {
  const withheld = listing.withheld ?? [];
  if (shape === 'link') {
    const more = withheld.some((p) => p === 'photos' || p === 'facts' || p === 'description');
    return more ? t('discover.card.moreAtSource') : undefined;
  }
  if (shape === 'text') return withheld.includes('photos') ? t('discover.card.photosAtSource') : t('discover.card.noPhoto');
  return undefined;
}

function SaveButton({ saved, onPress, floating, testID }: { readonly saved: boolean; onPress(): void; readonly floating: boolean; readonly testID: string }) {
  const { t } = useTranslation();
  const { colors, spacing, radii } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={saved ? t('discover.card.unsave') : t('discover.card.save')}
      accessibilityState={{ selected: saved }}
      hitSlop={4}
      testID={testID}
      style={({ pressed }) => ({
        ...(floating ? { position: 'absolute' as const, top: spacing.sm, right: spacing.sm } : {}),
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        minHeight: 40,
        minWidth: 40,
        paddingHorizontal: saved ? spacing.md : spacing.sm + 2,
        justifyContent: 'center',
        borderRadius: radii.pill,
        borderWidth: floating || saved ? 0 : 1,
        borderColor: colors.border,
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
  );
}

/** The quiet panel that stands where a photo would be, for a card without one. */
function Panel({ children, testID }: { readonly children: ReactNode; readonly testID: string }) {
  const { colors, spacing, radii } = useTheme();
  return (
    <View
      style={{
        gap: spacing.sm,
        padding: spacing.lg,
        borderRadius: radii.md,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.surface,
      }}
      testID={testID}
    >
      {children}
    </View>
  );
}

export const ListingFeedCard = memo(function ListingFeedCard({
  listing,
  position,
  testID,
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
  const shape = listingShape(listing);
  const domain = linkDomain(url);
  const source = sourceName(listing.source, t);

  const price = askingPriceText(listing, fmt, t);
  const priced = !!(listing.price && listing.currency);
  const sqmPrice = pricePerSqm(listing);
  const perSqm = sqmPrice && listing.currency ? t('discover.card.perSqm', { value: fmt.money(sqmPrice.toFixed(0), listing.currency, { wholeUnits: true }) }) : undefined;
  const floor =
    listing.floor === undefined
      ? undefined
      : listing.totalFloors
        ? t('discover.card.floorOf', { floor: listing.floor, total: listing.totalFloors })
        : t('discover.card.floor', { floor: listing.floor });
  // Rooms, area and parking are always on the card: what the source states, or that it does not state it.
  // When the source's terms keep the facts off PROPORA they are at the source, not missing, so nothing is said here.
  const factsAtSource = listing.withheld?.includes('facts') ?? false;
  const rooms = roomLayout(listing, lang) ?? (factsAtSource ? undefined : t('discover.card.roomsUnknown'));
  const area = listing.areaSqm ? t('listings.area', { value: fmt.number(listing.areaSqm, areaDigits(listing.areaSqm)) }) : factsAtSource ? undefined : t('discover.card.areaUnknown');
  const facts = [rooms, area, floor, listing.building].filter(Boolean);
  const detail = cardDetail(listing);
  const detailLine = detail ? cardDetailText(detail, t) : undefined;
  // What the source says about parking, "not stated" included, so silence is never read as yes.
  const parking = detail?.kind !== 'parking' && !factsAtSource ? parkingStatus(listing) : undefined;
  // A bailiff's sale: the price is where bidding starts, and bids are taken only between the dates.
  const sale = listing.sale
    ? [
        t('discover.card.auction'),
        listing.sale.biddingFrom && listing.sale.biddingTo ? t('discover.card.bidding', { from: fmt.date(listing.sale.biddingFrom), to: fmt.date(listing.sale.biddingTo) }) : undefined,
      ]
        .filter(Boolean)
        .join(' · ')
    : undefined;
  const place = [listing.neighborhood, placeName({ city: listing.city, country: listing.country }, lang, fmt.locale)].filter(Boolean).join(', ');
  const absence = absenceNote(listing, shape, t);
  // A link-only result has nothing more in the app: tapping it opens the source.
  const openCard = shape === 'link' && url && onOpenSource ? () => onOpenSource(url) : onOpen;
  // "Find similar" needs something to compare on.
  const similar = shape !== 'link' && onSimilar ? onSimilar : undefined;

  const label = [
    position ? t('discover.card.position', { position }) : undefined,
    selected ? t('assistant.results.selected') : undefined,
    shape === 'link' ? listing.title : undefined,
    price,
    sale,
    perSqm,
    place,
    ...facts,
    detailLine,
    parking ? t(`assistant.parkingStatus.${parking}`) : undefined,
    absence,
    difference,
    sourceLine,
  ]
    .filter(Boolean)
    .join('. ');

  const priceRow = (
    <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: spacing.sm }}>
      <Text
        variant={priced ? 'figureL' : 'headline'}
        color={priced ? 'text' : 'textSecondary'}
        style={priced ? { fontSize: 25, lineHeight: 30 } : undefined}
        testID={`${testID}-price`}
      >
        {price}
      </Text>
      {perSqm ? (
        <Text variant="footnote" color="textSecondary" style={{ fontVariant: ['tabular-nums'] }} testID={`${testID}-per-sqm`}>
          {perSqm}
        </Text>
      ) : null}
    </View>
  );
  const saleLine = sale ? (
    <Text variant="footnote" weight="semibold" style={{ color: colors.accentText }} testID={`${testID}-sale`}>
      {sale}
    </Text>
  ) : null;
  const placeAndFacts = (
    <>
      <Text variant="title3" numberOfLines={1} testID={`${testID}-place`}>
        {place}
      </Text>
      {facts.length ? (
        <Text variant="callout" color="textSecondary" numberOfLines={2} testID={`${testID}-facts`}>
          {facts.join(' · ')}
        </Text>
      ) : null}
    </>
  );
  /** The source by name and the site the link goes to: at the top of a card without a photo. */
  const sourceEyebrow = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs, flexShrink: 1 }} testID={`${testID}-source-name`}>
      <Icon name={shape === 'link' ? 'external' : 'document'} size={13} color={colors.accentText} />
      <Text variant="overline" numberOfLines={1} style={{ color: colors.accentText, flexShrink: 1 }}>
        {[source, domain].filter(Boolean).join(' · ')}
      </Text>
    </View>
  );

  let body: ReactNode;
  if (shape === 'rich') {
    body = (
      <View>
        <Pressable
          onPress={openCard}
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityHint={t('discover.card.detailsHint')}
          accessibilityState={{ selected }}
          testID={`${testID}-details`}
          style={({ pressed }) => ({ gap: spacing.md, opacity: pressed ? 0.92 : 1 })}
        >
          <ListingPhoto listing={listing} testID={`${testID}-photo`} />
          <View style={{ gap: 2 }}>
            {priceRow}
            {saleLine}
            {placeAndFacts}
          </View>
        </Pressable>
        {/* Kısa listem: on the photo, so the card keeps one row of actions. */}
        <SaveButton saved={saved} onPress={onToggleSave} floating testID={`${testID}-save`} />
      </View>
    );
  } else {
    body = (
      <Panel testID={`${testID}-panel`}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm }}>
          {sourceEyebrow}
          <SaveButton saved={saved} onPress={onToggleSave} floating={false} testID={`${testID}-save`} />
        </View>
        <Pressable
          onPress={openCard}
          accessibilityRole={shape === 'link' && url ? 'link' : 'button'}
          accessibilityLabel={label}
          accessibilityHint={shape === 'link' && url ? t('discover.card.openSourceHint', { name: source }) : t('discover.card.detailsHint')}
          accessibilityState={{ selected }}
          testID={`${testID}-details`}
          style={({ pressed }) => ({ gap: shape === 'link' ? spacing.sm : 2, opacity: pressed ? 0.75 : 1 })}
        >
          {shape === 'link' ? (
            <>
              {/* The source's own title, as written: the only description a link-only result has. */}
              <Text variant="title3" numberOfLines={3} testID={`${testID}-title`}>
                {listing.title}
              </Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
                <Icon name="location" size={14} color={colors.textSecondary} />
                <Text variant="footnote" color="textSecondary" numberOfLines={1} style={{ flexShrink: 1 }} testID={`${testID}-place`}>
                  {place}
                </Text>
              </View>
              <Text variant="subhead" color="textSecondary" testID={`${testID}-price`}>
                {price}
              </Text>
            </>
          ) : (
            <>
              {priceRow}
              {saleLine}
              {placeAndFacts}
            </>
          )}
        </Pressable>
        {absence ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingTop: spacing.xs }} testID={`${testID}-absence`}>
            <Icon name="photo" size={14} color={colors.textTertiary} />
            <Text variant="caption" color="textTertiary" style={{ flexShrink: 1 }}>
              {absence}
            </Text>
          </View>
        ) : null}
      </Panel>
    );
  }

  return (
    <View style={{ gap: spacing.md }} testID={testID}>
      {body}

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
            accessibilityLabel={domain ? `${t('discover.card.openSource')}, ${domain}` : t('discover.card.openSource')}
            accessibilityHint={t('discover.card.openSourceHint', { name: source })}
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
        {/* A home listed by several sources keeps every original link. */}
        {onOpenSource
          ? (listing.alsoListedAt ?? []).map((copy, i) =>
              copy.url ? (
                <Pressable
                  key={copy.id}
                  onPress={() => onOpenSource(copy.url!)}
                  accessibilityRole="link"
                  accessibilityLabel={t('discover.card.openCopy', { name: [sourceName(copy.source, t), linkDomain(copy.url)].filter(Boolean).join(', ') })}
                  accessibilityHint={t('discover.card.openSourceHint', { name: sourceName(copy.source, t) })}
                  testID={`${testID}-copy-link-${i + 1}`}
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
                  <Text variant="subhead" weight="semibold">
                    {t('discover.card.openCopy', { name: sourceName(copy.source, t) })}
                  </Text>
                  <Icon name="external" size={15} color={colors.text} />
                </Pressable>
              ) : null,
            )
          : null}
        {similar ? (
          <Pressable
            onPress={similar}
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
