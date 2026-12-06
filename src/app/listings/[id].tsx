/**
 * One property for sale. Everything here is source data from the listing,
 * shown as stated and labelled as unchecked. The two actions that matter
 * when looking for a home stay at the bottom of the screen: "İlanı aç"
 * (the original listing at its source) and Kısa listem. "Yatırım analizi"
 * holds the rental yield, mortgage and full analysis tools, all started from
 * this listing's price, for later. The source, any other agency listing the
 * same home, and the original listing's link are at the end.
 */
import { Image } from 'expo-image';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo } from 'react';
import { ScrollView, View } from 'react-native';

import { KeyValue } from '@/components/common/KeyValue';
import { NotFoundView } from '@/components/common/StateViews';
import { AnalysisRow } from '@/components/lists/AnalysisRow';
import { useListingFacts } from '@/components/lists/ListingCard';
import { useSourceLine } from '@/components/discover/ListingFeedCard';
import { Badge, Button, Card, Icon, ListRow, Screen, Section, Skeleton, Text } from '@/components/ui';
import { useAnalyses } from '@/data/hooks';
import { countryName } from '@/domain/reference';
import { areaDigits } from '@/features/listings/area';
import { seenIdsOf, useSeenListings } from '@/features/discover/seen';
import { openListingSource } from '@/features/discover/useCurrentSearch';
import { pricePerSqm } from '@/features/listings/filter';
import { photoFit, photoSource } from '@/features/listings/photo';
import { useMetroLabel } from '@/features/listings/metro/useMetroLabel';
import { useListing, usePlaceRentals } from '@/features/listings/providers';
import { estimateRent } from '@/features/listings/rentEvidence';
import { useSavedListings } from '@/features/listings/saved';
import { sourceName } from '@/features/listings/sourceName';
import type { Listing } from '@/features/listings/types';
import { askingPriceText } from '@/features/listings/priceText';
import { useFormat } from '@/hooks/useFormat';
import { useLocale } from '@/hooks/useLocale';
import { useTranslation } from '@/i18n';
import { track } from '@/lib/analytics';
import { useTheme } from '@/theme/ThemeProvider';

export default function ListingScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const listing = useListing(id);
  if (listing.isLoading) return <Skeleton height={240} />;
  if (!listing.data) return <NotFoundView />;
  return <ListingDetail listing={listing.data} />;
}

function ListingDetail({ listing }: { readonly listing: Listing }) {
  const { t } = useTranslation();
  const fmt = useFormat();
  const locale = useLocale();
  const { colors, spacing, radii } = useTheme();
  const analyses = useAnalyses();
  const facts = useListingFacts(listing);
  const metro = useMetroLabel(listing);
  const saved = useSavedListings((s) => s.items.some((x) => x.listingId === listing.id));
  const fixedCopy = listing.source.fixedCopy;
  // Made up for trying the app: a fixed copy of a real listing is not.
  const demo = listing.source.kind === 'demo' && !fixedCopy;
  const url = listing.url;
  const sourceLine = useSourceLine(listing);
  const openSource = (target: string) => {
    track('listing_source_opened', { mode: listing.source.kind, from: 'detail' });
    openListingSource(target);
  };
  const toggleSave = () => {
    if (saved) useSavedListings.getState().remove(listing.id);
    else if (useSavedListings.getState().save(listing)) track('listing_saved', { mode: listing.source.kind, from: 'detail' });
  };
  const perSqm = pricePerSqm(listing);
  const location = [listing.neighborhood, listing.city, countryName(listing.country, locale)].filter(Boolean).join(', ');
  const existing = useMemo(
    () => (analyses.data ?? []).filter((a) => a.listingOrigin?.listingId === listing.id),
    [analyses.data, listing.id],
  );
  const rentals = usePlaceRentals(listing.source.kind, { city: listing.city, country: listing.country });
  const rent = useMemo(() => estimateRent(listing, rentals.data ?? []), [listing, rentals.data]);
  const rentEstimate = rent.kind === 'estimate' ? rent : undefined;

  // An opened listing counts as seen: "Başka evler göster" will not bring it back.
  useEffect(() => {
    useSeenListings.getState().markSeen(seenIdsOf([listing]));
  }, [listing]);

  const rows: { label: string; value: string }[] = [
    {
      label: t('listings.askingPrice'),
      value: askingPriceText(listing, fmt, t),
    },
    { label: t('listings.location'), value: location },
    ...(listing.propertyType ? [{ label: t('listings.propertyType'), value: t(`propertyType.${listing.propertyType}`) }] : []),
    ...(listing.areaSqm
      ? [
          {
            label: t('analyzer.area'),
            value: t('listings.area', { value: fmt.number(listing.areaSqm, areaDigits(listing.areaSqm)) }),
          },
        ]
      : []),
    ...(listing.rooms !== undefined
      ? [
          {
            label: t('listings.rooms'),
            value: listing.country === 'BG' ? t('listings.roomsValue', { count: listing.rooms }) : String(listing.rooms),
          },
        ]
      : []),
    ...(listing.bedrooms !== undefined
      ? [
          {
            label: t('listings.bedrooms'),
            value: listing.bedrooms === 0 ? t('listings.studio') : String(listing.bedrooms),
          },
        ]
      : []),
    ...(listing.floor !== undefined
      ? [
          {
            label: t('listings.floor'),
            value: listing.totalFloors
              ? t('listings.floorOf', {
                  floor: listing.floor,
                  total: listing.totalFloors,
                })
              : String(listing.floor),
          },
        ]
      : []),
    ...(listing.building ? [{ label: t('listings.building'), value: listing.building }] : []),
    ...(listing.buildingYear
      ? [
          {
            label: t('listings.buildingYear'),
            value: String(listing.buildingYear),
          },
        ]
      : []),
    ...(listing.roomDescription ? [{ label: t('listings.roomWords'), value: `“${listing.roomDescription}”` }] : []),
    {
      label: t('listings.parking'),
      value: t(`listings.parkingInfo.${listing.parking}`),
    },
    ...(listing.buyerCommission ? [{ label: t('listings.buyerCommission'), value: t(`report.commission.${listing.buyerCommission}`) }] : []),
    ...(listing.facing
      ? [
          {
            label: t('listings.facing'),
            value: t(listing.facing.part === 'living_room' ? 'discover.detail.facingLivingRoom' : 'discover.detail.facing', {
              direction: t(`discover.direction.${listing.facing.direction}`),
            }),
          },
        ]
      : []),
    ...(listing.terrace ? [{ label: t('listings.terrace'), value: t(`listings.terraceKind.${listing.terrace}`) }] : []),
    ...(metro ? [{ label: t('assistant.compare.metro'), value: metro }] : []),
    ...(listing.listedOn ? [{ label: t('listings.listedOn'), value: fmt.date(listing.listedOn) }] : []),
  ];

  return (
    <Screen
      underHeader
      testID="listing-screen"
      footer={
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          {url ? (
            <Button
              label={t('discover.card.openSource')}
              icon="external"
              onPress={() => openSource(url)}
              accessibilityHint={t('discover.card.openSourceHint', { name: sourceName(listing.source, t) })}
              style={{ flex: 1 }}
              testID="listing-open-source"
            />
          ) : null}
          <Button
            label={saved ? t('discover.card.inShortlist') : t('discover.card.save')}
            icon={saved ? 'bookmarkFilled' : 'bookmark'}
            variant="secondary"
            onPress={toggleSave}
            accessibilityHint={saved ? t('discover.card.unsave') : undefined}
            style={{ flex: url ? undefined : 1 }}
            testID="listing-save"
          />
        </View>
      }
    >
      <Stack.Screen options={{ title: listing.neighborhood ?? listing.city }} />
      <View style={{ gap: spacing.lg, marginBottom: spacing.xxl }}>
        {listing.photos.length ? (
          <ScrollView horizontal={listing.photos.length > 1} showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm, flexGrow: 1 }}>
            {listing.photos.map((p, i) => (
              <View key={`${i}-${p.uri}`} style={{ width: listing.photos.length > 1 ? 300 : '100%' }} testID={`listing-photo-${i + 1}`}>
                <Image
                  source={photoSource(p)}
                  contentFit={photoFit(p)}
                  transition={150}
                  accessibilityLabel={[p.kind ? t(`discover.photoKind.${p.kind}`) : undefined, `${listing.title} ${i + 1}/${listing.photos.length}`].filter(Boolean).join(', ')}
                  style={{
                    width: '100%',
                    aspectRatio: 4 / 3,
                    borderRadius: radii.md,
                    backgroundColor: p.kind === 'floor_plan' ? colors.surface : colors.surfaceMuted,
                  }}
                />
                {p.kind ? (
                  <View
                    style={{ position: 'absolute', left: spacing.sm, bottom: spacing.sm, paddingHorizontal: spacing.sm, paddingVertical: 3, borderRadius: radii.sm - 2, backgroundColor: colors.background }}
                    testID={`listing-photo-${i + 1}-kind`}
                  >
                    <Text variant="caption" weight="semibold">
                      {t(`discover.photoKind.${p.kind}`)}
                    </Text>
                  </View>
                ) : null}
              </View>
            ))}
          </ScrollView>
        ) : (
          <View
            style={{
              height: 120,
              borderRadius: radii.md,
              backgroundColor: colors.surfaceMuted,
              alignItems: 'center',
              justifyContent: 'center',
              gap: spacing.xs,
            }}
          >
            <Icon name="photo" size={24} color={colors.textTertiary} />
            <Text variant="caption" color="textTertiary">
              {t('listings.noPhoto')}
            </Text>
          </View>
        )}

        <View style={{ gap: spacing.xs }}>
          {demo ? <Badge label={t('listings.demoBadge')} tone="warning" /> : null}
          <Text variant="figureL" testID="listing-price">
            {askingPriceText(listing, fmt, t)}
          </Text>
          {perSqm && listing.currency ? (
            <Text variant="footnote" color="textSecondary">
              {t('listings.pricePerSqm', {
                value: fmt.money(perSqm, listing.currency, {
                  wholeUnits: true,
                }),
              })}
            </Text>
          ) : null}
          <Text variant="title2">{listing.title}</Text>
          <Button
            label={t('listings.similar')}
            icon="similar"
            variant="secondary"
            size="sm"
            onPress={() => {
              track('similar_homes_opened', { mode: listing.source.kind, from: 'detail' });
              router.push({ pathname: '/similar/[id]', params: { id: listing.id } });
            }}
            accessibilityHint={t('discover.card.similarHint')}
            style={{ alignSelf: 'flex-start', marginVertical: spacing.xs }}
            testID="listing-similar"
          />
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: spacing.xs,
            }}
          >
            <Icon name="location" size={14} color={colors.textSecondary} />
            <Text variant="footnote" color="textSecondary" style={{ flex: 1 }}>
              {location}
            </Text>
          </View>
          <View
            style={{
              flexDirection: 'row',
              flexWrap: 'wrap',
              gap: spacing.md,
              marginTop: spacing.xs,
            }}
          >
            {facts.map((f) => (
              <View
                key={f.icon}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: spacing.xs,
                }}
              >
                <Icon name={f.icon} size={14} color={colors.textSecondary} />
                <Text variant="footnote">{f.label}</Text>
              </View>
            ))}
          </View>
        </View>

        {fixedCopy ? (
          <Card tone="muted" testID="listing-fixed-copy">
            <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' }}>
              <Icon name="info" size={18} color={colors.accentText} />
              <Text variant="footnote" style={{ flex: 1 }}>
                {t('listings.fixedCopyNotice', { name: sourceName(listing.source, t), date: fmt.date(fixedCopy.copiedOn) })}
              </Text>
            </View>
          </Card>
        ) : null}
        {demo ? (
          <Card tone="muted">
            <View
              style={{
                flexDirection: 'row',
                gap: spacing.sm,
                alignItems: 'flex-start',
              }}
            >
              <Icon name="warning" size={18} color={colors.warning} />
              <Text variant="footnote" style={{ flex: 1 }}>
                {t('listings.demoBanner')}
              </Text>
            </View>
          </Card>
        ) : null}
      </View>

      <Section title={t('listings.sourceData')} caption={t('listings.sourceDataBody')}>
        <Card>
          {rows.map((r) => (
            <KeyValue key={r.label} label={r.label} value={r.value} />
          ))}
        </Card>
      </Section>

      {/* Yield and mortgage tools live here, on the property, not on Keşfet. */}
      <Section title={t('listings.investment')} caption={t('listings.investmentBody')}>
        <Card padded={false} style={{ paddingHorizontal: spacing.lg }} testID="listing-investment">
          <ListRow
            icon="trendingUp"
            title={t('listings.yield')}
            subtitle={
              rentEstimate
                ? t('listings.yieldHint', {
                    rent: fmt.money(rentEstimate.monthlyRent.toString(), rentEstimate.currency, { wholeUnits: true }),
                    count: rentEstimate.comparables.length,
                  })
                : t('listings.yieldHintNoRent')
            }
            onPress={() =>
              router.push({
                pathname: '/calculator',
                params: {
                  mode: 'yield',
                  price: listing.price,
                  currency: listing.currency,
                  ...(rentEstimate ? { rent: rentEstimate.monthlyRent.toString(), rentCount: String(rentEstimate.comparables.length) } : {}),
                },
              })
            }
            testID="listing-yield"
          />
          <ListRow
            icon="calculator"
            title={t('listings.mortgage')}
            subtitle={t('listings.mortgageHint')}
            onPress={() => router.push({ pathname: '/calculator', params: { mode: 'mortgage', price: listing.price, currency: listing.currency } })}
            testID="listing-mortgage"
          />
          <ListRow
            icon="analyze"
            title={t('listings.analyze')}
            subtitle={t('analyze.newAnalysisBody')}
            divider={false}
            onPress={() => {
              track('listing_analyzed', { mode: listing.source.kind });
              router.push({ pathname: '/analysis/from-listing', params: { id: listing.id } });
            }}
            testID="listing-analyze"
          />
        </Card>
      </Section>

      {listing.description ? (
        <Section title={t('listings.description')}>
          <Card>
            <Text variant="body">{listing.description}</Text>
          </Card>
        </Section>
      ) : null}

      <Section title={t('listings.sourceTitle')}>
        <Card testID="listing-source">
          <Text variant="headline">{sourceName(listing.source, t)}</Text>
          <Text variant="footnote" color="textSecondary" style={{ marginTop: spacing.xs }}>
            {fixedCopy ? sourceLine : `${t('listings.retrievedAt')}: ${fmt.date(listing.retrievedAt)}`}
          </Text>
          {url ? (
            <Button
              label={t('listings.openOriginal')}
              icon="external"
              variant="secondary"
              size="sm"
              onPress={() => openSource(url)}
              style={{ alignSelf: 'flex-start', marginTop: spacing.md }}
              testID="listing-open-original"
            />
          ) : (
            <Text variant="footnote" color="textSecondary" style={{ marginTop: spacing.sm }} testID="listing-no-original">
              {t('listings.demoNoOriginal')}
            </Text>
          )}
          {listing.alsoListedAt?.length ? (
            <View style={{ marginTop: spacing.lg, gap: spacing.sm }} testID="listing-also-listed">
              <Text variant="subhead" weight="semibold">
                {t('listings.alsoListedAt')}
              </Text>
              {listing.alsoListedAt.map((c) => {
                const copyUrl = c.url;
                return (
                  <View key={c.id} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm }}>
                    <Text variant="footnote" style={{ flex: 1 }}>
                      {`${sourceName(c.source, t)} · ${askingPriceText(c, fmt, t)}`}
                    </Text>
                    {copyUrl ? (
                      <Button label={t('listings.openOriginal')} icon="external" variant="ghost" size="sm" onPress={() => openSource(copyUrl)} />
                    ) : null}
                  </View>
                );
              })}
              <Text variant="caption" color="textTertiary">
                {t('listings.alsoListedAtBody')}
              </Text>
            </View>
          ) : null}
        </Card>
      </Section>

      {existing.length ? (
        <Section title={t('listings.yourAnalyses')}>
          <Card padded={false} style={{ paddingHorizontal: spacing.lg }}>
            {existing.map((a, i) => (
              <AnalysisRow key={a.id} item={a} divider={i < existing.length - 1} />
            ))}
          </Card>
        </Section>
      ) : null}
    </Screen>
  );
}
