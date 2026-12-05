/**
 * One listing, built to be scanned: the photo, the asking price, the
 * neighbourhood, the layout and area, one factual reason it fits the search,
 * where it comes from, and "Benzerlerini bul". On Discover the result number
 * is the position the user can refer to ("ikinciyi kaydet"); among similar
 * or other homes there is no number, and `note` says how the home differs.
 */
import type { TFunction } from 'i18next';
import { memo } from 'react';
import { Pressable, View } from 'react-native';

import { Icon, Text } from '@/components/ui';
import { caveat, matchReason, roomLayout, type Lang, type MatchReason } from '@/features/discover/presentation';
import { distanceLabel } from '@/features/listings/metro/useMetroLabel';
import { sourceName } from '@/features/listings/sourceName';
import type { Listing, ListingFilters } from '@/features/listings/types';
import { useFormat, type Formatters } from '@/hooks/useFormat';
import { useTranslation } from '@/i18n';
import { D } from '@/lib/finance';
import { useTheme } from '@/theme/ThemeProvider';

import { ListingPhoto } from './ListingPhoto';

export interface ListingFeedCardProps {
  readonly listing: Listing;
  /** The number the assistant knows the result by; shown on the photo. */
  readonly position?: number;
  /** Base of the card's test ids, e.g. "assistant-result-2". */
  readonly testID: string;
  readonly criteria: ListingFilters;
  readonly selected?: boolean;
  readonly saved: boolean;
  /** One line on how this home differs from another (similar homes). */
  readonly note?: string;
  onOpen(): void;
  onToggleSave(): void;
  onSimilar?(): void;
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
  testID,
  criteria,
  selected = false,
  saved,
  note: difference,
  onOpen,
  onToggleSave,
  onSimilar,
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
  const copies = listing.alsoListedAt?.length ?? 0;
  const source = [
    t('discover.card.source', { name: sourceName(listing.source, t) }),
    copies ? t('discover.card.alsoAt', { count: copies }) : undefined,
  ]
    .filter(Boolean)
    .join(' ');
  const sourceLine = demo ? source : `${source} · ${t('discover.live.read', { date: fmt.date(listing.retrievedAt) })}`;

  return (
    <Pressable
      onPress={onOpen}
      accessibilityRole="button"
      accessibilityLabel={[
        position ? t('discover.card.position', { position }) : undefined,
        selected ? t('assistant.results.selected') : undefined,
        demo ? t('listings.demoBadge') : undefined,
        price,
        place,
        ...facts,
        difference,
        listing.roomDescription ? t('discover.card.sourceWords', { text: listing.roomDescription }) : undefined,
        reasonLine,
        note.parking ? t(`assistant.parkingStatus.${note.parking}`) : undefined,
        note.metroUnknown ? t('assistant.metro.unknown') : undefined,
        sourceLine,
      ]
        .filter(Boolean)
        .join('. ')}
      accessibilityState={{ selected }}
      testID={testID}
      style={({ pressed }) => ({ gap: spacing.md, opacity: pressed ? 0.9 : 1 })}
    >
      <ListingPhoto
        listing={listing}
        overlay={
          <>
            <View style={{ position: 'absolute', top: spacing.md, left: spacing.md, flexDirection: 'row', gap: spacing.xs }}>
              {position ? (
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
              ) : null}
              {demo ? (
                <View
                  style={{ height: 28, paddingHorizontal: spacing.sm, borderRadius: radii.pill, justifyContent: 'center', backgroundColor: colors.background }}
                  testID={`${testID}-sample`}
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
              testID={`${testID}-save`}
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
          <Text variant="figureL" style={{ fontSize: 24, lineHeight: 30 }} testID={`${testID}-price`}>
            {price}
          </Text>
          {perSqm ? (
            <Text variant="footnote" color="textSecondary" style={{ fontVariant: ['tabular-nums'] }}>
              {perSqm}
            </Text>
          ) : null}
        </View>
        <Text variant="headline" weight="medium" style={{ fontSize: 17 }} numberOfLines={1} testID={`${testID}-place`}>
          {place}
        </Text>
        <Text variant="footnote" color="textSecondary" numberOfLines={2}>
          {facts.join(' · ')}
          {listing.roomDescription ? <Text variant="footnote" color="textTertiary">{` · ${t('discover.card.sourceWords', { text: listing.roomDescription })}`}</Text> : null}
        </Text>
        {difference ? (
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.xs, marginTop: 3 }} testID={`${testID}-difference`}>
            <Icon name="compare" size={15} color={colors.accentText} style={{ marginTop: 1 }} />
            <Text variant="footnote" weight="semibold" style={{ flex: 1, color: colors.accentText }}>
              {difference}
            </Text>
          </View>
        ) : null}
        {reasonLine && !difference ? (
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.xs, marginTop: 3 }} testID={`${testID}-reason`}>
            <Icon name="check" size={15} color={colors.accentText} style={{ marginTop: 1 }} />
            <Text variant="footnote" style={{ flex: 1 }}>
              {reasonLine}
            </Text>
          </View>
        ) : null}
        {note.parking ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }} testID={`${testID}-parking`}>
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
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm, marginTop: spacing.xs }}>
          <Text variant="caption" color="textTertiary" style={{ flex: 1 }} numberOfLines={2} testID={`${testID}-source`}>
            {sourceLine}
          </Text>
          {onSimilar ? (
            <Pressable
              onPress={onSimilar}
              accessibilityRole="button"
              accessibilityLabel={t('discover.card.similar')}
              accessibilityHint={t('discover.card.similarHint')}
              hitSlop={4}
              testID={`${testID}-similar`}
              style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                minHeight: 40,
                paddingHorizontal: spacing.md,
                borderRadius: radii.pill,
                borderWidth: 1,
                borderColor: colors.accent,
                backgroundColor: pressed ? colors.surfaceMuted : 'transparent',
              })}
            >
              <Icon name="similar" size={15} color={colors.accentText} />
              <Text variant="subhead" weight="semibold" style={{ color: colors.accentText }}>
                {t('discover.card.similar')}
              </Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
});
