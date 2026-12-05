/**
 * One property for sale. Everything here is source data from the listing,
 * shown as stated and labelled as unchecked. "Analyze investment" carries
 * the price, currency, location and size into the analysis, so nothing has
 * to be copied or typed again.
 */
import { Image } from 'expo-image';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useMemo } from 'react';
import { ScrollView, View } from 'react-native';

import { KeyValue } from '@/components/common/KeyValue';
import { NotFoundView } from '@/components/common/StateViews';
import { AnalysisRow } from '@/components/lists/AnalysisRow';
import { useListingFacts } from '@/components/lists/ListingCard';
import { Badge, Button, Card, Icon, ListRow, Screen, Section, Skeleton, Text } from '@/components/ui';
import { useAnalyses } from '@/data/hooks';
import { countryName } from '@/domain/reference';
import { pricePerSqm } from '@/features/listings/filter';
import { useMetroLabel } from '@/features/listings/metro/useMetroLabel';
import { useListing } from '@/features/listings/providers';
import { useSavedListings } from '@/features/listings/saved';
import type { Listing } from '@/features/listings/types';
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
  const demo = listing.source.kind === 'demo';
  const url = listing.url;
  const perSqm = pricePerSqm(listing);
  const location = [listing.neighborhood, listing.city, countryName(listing.country, locale)].filter(Boolean).join(', ');
  const existing = useMemo(
    () => (analyses.data ?? []).filter((a) => a.listingOrigin?.listingId === listing.id),
    [analyses.data, listing.id],
  );

  const rows: { label: string; value: string }[] = [
    {
      label: t('listings.askingPrice'),
      value: fmt.money(listing.price, listing.currency, { wholeUnits: true }),
    },
    { label: t('listings.location'), value: location },
    {
      label: t('listings.propertyType'),
      value: t(`propertyType.${listing.propertyType}`),
    },
    ...(listing.areaSqm
      ? [
          {
            label: t('analyzer.area'),
            value: t('listings.area', { value: fmt.number(listing.areaSqm) }),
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
    ...(metro ? [{ label: t('assistant.compare.metro'), value: metro }] : []),
    ...(listing.listedOn ? [{ label: t('listings.listedOn'), value: fmt.date(listing.listedOn) }] : []),
  ];

  return (
    <Screen
      underHeader
      testID="listing-screen"
      footer={
        <Button
          label={t('listings.analyze')}
          icon="analyze"
          size="lg"
          fullWidth
          onPress={() => {
            track('listing_analyzed', { mode: listing.source.kind });
            router.push({
              pathname: '/analysis/from-listing',
              params: { id: listing.id },
            });
          }}
          testID="listing-analyze"
        />
      }
    >
      <Stack.Screen options={{ title: listing.neighborhood ?? listing.city }} />
      <View style={{ gap: spacing.lg, marginBottom: spacing.xxl }}>
        {listing.photos.length ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
            {listing.photos.map((p, i) => (
              <Image
                key={p.uri}
                source={{ uri: p.uri }}
                contentFit="cover"
                transition={150}
                accessibilityLabel={`${listing.title} ${i + 1}/${listing.photos.length}`}
                style={{
                  width: 300,
                  aspectRatio: 4 / 3,
                  borderRadius: radii.md,
                  backgroundColor: colors.surfaceMuted,
                }}
              />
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
            {fmt.money(listing.price, listing.currency, { wholeUnits: true })}
          </Text>
          {perSqm ? (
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
            label={saved ? t('listings.savedListing') : t('listings.save')}
            icon={saved ? 'bookmarkFilled' : 'bookmark'}
            variant="secondary"
            size="sm"
            onPress={() => {
              if (saved) useSavedListings.getState().remove(listing.id);
              else if (useSavedListings.getState().save(listing)) track('listing_saved', { mode: listing.source.kind, from: 'detail' });
            }}
            accessibilityHint={saved ? t('saved.remove') : undefined}
            style={{ alignSelf: 'flex-start', marginVertical: spacing.xs }}
            testID="listing-save"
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

      {/* Mortgage tools live here, on the property, not on Discover. */}
      <Section title={t('listings.financing')}>
        <Card padded={false} style={{ paddingHorizontal: spacing.lg }}>
          <ListRow
            icon="calculator"
            title={t('listings.mortgage')}
            subtitle={t('listings.mortgageHint')}
            divider={false}
            onPress={() => router.push({ pathname: '/calculator', params: { mode: 'mortgage', price: listing.price, currency: listing.currency } })}
            testID="listing-mortgage"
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
          <Text variant="headline">{listing.source.name}</Text>
          <Text variant="footnote" color="textSecondary" style={{ marginTop: spacing.xs }}>
            {`${t('listings.retrievedAt')}: ${fmt.date(listing.retrievedAt)}`}
          </Text>
          {url ? (
            <Button
              label={t('listings.openOriginal')}
              icon="external"
              variant="secondary"
              size="sm"
              onPress={() => void WebBrowser.openBrowserAsync(url)}
              style={{ alignSelf: 'flex-start', marginTop: spacing.md }}
              testID="listing-open-original"
            />
          ) : (
            <Text variant="footnote" color="textSecondary" style={{ marginTop: spacing.sm }}>
              {t('listings.demoNoOriginal')}
            </Text>
          )}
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
