/**
 * Property search for one market. Plain filters come first; a sentence can
 * also set them, and the filters it read are shown so the user can check and
 * change them. Demo and live listings are separate modes and never mixed.
 *
 * Params: market (a market id, e.g. "sofia"), country (a country picked in
 * Discover; when it has no market, the screen offers a manual analysis).
 */
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';

import { LoadingList } from '@/components/common/StateViews';
import { ListingCard } from '@/components/lists/ListingCard';
import {
  Badge,
  Button,
  Card,
  ChipGroup,
  EmptyState,
  Icon,
  NumberField,
  Screen,
  Section,
  Segmented,
  SelectField,
  Text,
  TextField,
} from '@/components/ui';
import { useAnalyses } from '@/data/hooks';
import { countryName } from '@/domain/reference';
import { PROPERTY_TYPES, type PropertyType } from '@/domain/types';
import { marketById, MARKETS, marketsInCountry } from '@/features/listings/markets';
import { hasLiveSource, liveErrorCodeOf, useListingSearch } from '@/features/listings/providers';
import { parseListingQuery, type ParsedListingQuery } from '@/features/listings/query';
import { useListingSearchStore } from '@/features/listings/store';
import { BEDROOM_OPTIONS, LISTING_SORTS, type BedroomOption, type ListingFilters, type ListingSort } from '@/features/listings/types';
import { useFormat } from '@/hooks/useFormat';
import { useLocale } from '@/hooks/useLocale';
import { useCurrencyOptions } from '@/hooks/useReferenceOptions';
import { useTranslation } from '@/i18n';
import { track } from '@/lib/analytics';
import { useTheme } from '@/theme/ThemeProvider';

const SEARCH_TYPES = PROPERTY_TYPES.filter((p) => p !== 'other');

export default function ListingsScreen() {
  const params = useLocalSearchParams<{ market?: string; country?: string }>();
  const openMarket = useListingSearchStore((s) => s.openMarket);
  const requested = marketById(params.market) ?? (params.country ? marketsInCountry(params.country)[0] : undefined);

  useEffect(() => {
    if (requested) openMarket(requested.id);
  }, [requested, openMarket]);

  if (!requested && params.country) return <NoMarket country={params.country} />;
  return <ListingSearch />;
}

/** A country picked in Discover that has no property search yet. */
function NoMarket({ country }: { readonly country: string }) {
  const { t } = useTranslation();
  const locale = useLocale();
  const name = countryName(country, locale);
  return (
    <Screen underHeader testID="listings-no-market">
      <EmptyState
        icon="search"
        title={t('listings.noMarketTitle', { country: name })}
        body={t('listings.noMarketBody', { country: name })}
        actionLabel={t('listings.analyzeManually')}
        onAction={() => router.push({ pathname: '/analysis/edit', params: { country } })}
        secondaryLabel={t('listings.searchPilot')}
        onSecondary={() => router.setParams({ market: MARKETS[0]?.id, country: undefined })}
      />
    </Screen>
  );
}

function ListingSearch() {
  const { t } = useTranslation();
  const { colors, spacing } = useTheme();
  const locale = useLocale();
  const fmt = useFormat();
  const currencyOptions = useCurrencyOptions();
  const analyses = useAnalyses();
  const { mode, filters, query, setMode, setFilters, applyInferred, setQuery, reset } = useListingSearchStore();
  const [parsed, setParsed] = useState<ParsedListingQuery | null>(null);
  const search = useListingSearch(mode, filters);
  const market = marketById(filters.market) ?? MARKETS[0];
  const marketName = market ? `${t(`markets.${market.id}`)}, ${countryName(market.country, locale)}` : '';
  const liveConnected = hasLiveSource(filters.market);
  const set = (patch: Partial<ListingFilters>) => setFilters(patch);

  // Saved analyses that started from a listing, newest first, for "Compare saved properties".
  const fromListings = useMemo(
    () => (analyses.data ?? []).filter((a) => a.listingOrigin).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    [analyses.data],
  );

  const applyQuery = () => {
    const result = parseListingQuery(query);
    setParsed(result);
    if (result.understood.length) applyInferred(result.filters);
    track('listings_searched', {
      mode,
      from_text: true,
      filters_read: result.understood.length,
    });
  };

  const priceLabel = (f: ListingFilters) => {
    const money = (v: string) => fmt.money(v, f.currency, { wholeUnits: true });
    if (f.minPrice && f.maxPrice) return `${money(f.minPrice)} – ${money(f.maxPrice)}`;
    if (f.minPrice) return t('listings.priceFrom', { value: money(f.minPrice) });
    if (f.maxPrice) return t('listings.priceUpTo', { value: money(f.maxPrice) });
    return '';
  };

  const understoodLabels = (p: ParsedListingQuery): string[] =>
    p.understood.map((facet) => {
      const f = p.filters;
      switch (facet) {
        case 'market':
          return `${t('listings.city')}: ${f.market ? t(`markets.${f.market as 'sofia'}`) : ''}`;
        case 'propertyType':
          return `${t('listings.propertyType')}: ${f.propertyType ? t(`propertyType.${f.propertyType}`) : ''}`;
        case 'price':
          return t('listings.understoodPrice', {
            range: priceLabel({ ...filters, ...f }),
          });
        case 'currency':
          return `${t('listings.currency')}: ${f.currency ?? ''}`;
        case 'bedrooms':
          return `${t('listings.bedrooms')}: ${(f.bedrooms ?? []).map((b) => t(`listings.bedroomOption.${b}`)).join(', ')}`;
        case 'parking':
          return `${t('listings.parking')}: ${f.parking === 'preferred' ? t('listings.parkingPreferred') : t('listings.parkingRequired')}`;
        case 'purpose':
          return f.purpose ? t(`assistant.chip.purpose.${f.purpose}`) : '';
      }
    });

  return (
    <Screen underHeader testID="listings-screen">
      <View style={{ gap: spacing.md, marginBottom: spacing.xxl }}>
        <Text variant="title2">{marketName}</Text>
        <Segmented
          accessibilityLabel={t('listings.modeLabel')}
          value={mode}
          onChange={setMode}
          options={[
            { value: 'live', label: t('listings.modeLive') },
            { value: 'demo', label: t('listings.modeDemo') },
          ]}
        />

        {mode === 'demo' ? (
          <Card tone="muted" testID="listings-demo-banner">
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

        {mode === 'live' && !liveConnected ? (
          <Card testID="listings-live-unavailable">
            <Text variant="headline">{t('listings.liveNotConnectedTitle')}</Text>
            <Text variant="footnote" color="textSecondary" style={{ marginTop: spacing.xs }}>
              {t('listings.liveNotConnectedBody', {
                market: market ? t(`markets.${market.id}`) : '',
              })}
            </Text>
            <Button
              label={t('listings.showDemo')}
              variant="secondary"
              size="sm"
              onPress={() => setMode('demo')}
              style={{ alignSelf: 'flex-start', marginTop: spacing.md }}
              testID="listings-show-demo"
            />
          </Card>
        ) : null}
      </View>

      <Section
        title={t('listings.filters')}
        actionLabel={t('listings.reset')}
        onAction={() => {
          reset();
          setParsed(null);
        }}
      >
        <SelectField
          label={t('listings.city')}
          value={filters.market}
          searchable={false}
          options={MARKETS.map((m) => ({
            value: m.id,
            label: `${t(`markets.${m.id}`)}, ${countryName(m.country, locale)}`,
          }))}
          onChange={(id) => useListingSearchStore.getState().openMarket(id)}
          testID="listings-city"
        />
        <Text variant="caption" color="textTertiary">
          {t('listings.propertyType')}
        </Text>
        <ChipGroup
          multiple={false}
          selected={[filters.propertyType ?? 'any']}
          onChange={([v]) =>
            set({
              propertyType: !v || v === 'any' ? undefined : (v as PropertyType),
            })
          }
          options={[
            { value: 'any', label: t('listings.anyType') },
            ...SEARCH_TYPES.map((p) => ({
              value: p,
              label: t(`propertyType.${p}`),
            })),
          ]}
        />
        <SelectField
          label={t('listings.currency')}
          value={filters.currency}
          options={currencyOptions}
          onChange={(currency) => set({ currency })}
          testID="listings-currency"
        />
        <View style={{ flexDirection: 'row', gap: spacing.md }}>
          <View style={{ flex: 1 }}>
            <NumberField
              label={t('listings.minPrice')}
              value={filters.minPrice}
              onChange={(minPrice) => set({ minPrice })}
              suffix={filters.currency}
              testID="listings-min-price"
            />
          </View>
          <View style={{ flex: 1 }}>
            <NumberField
              label={t('listings.maxPrice')}
              value={filters.maxPrice}
              onChange={(maxPrice) => set({ maxPrice })}
              suffix={filters.currency}
              testID="listings-max-price"
            />
          </View>
        </View>
        <Text variant="caption" color="textTertiary">
          {t('listings.bedrooms')}
        </Text>
        <ChipGroup
          selected={filters.bedrooms}
          onChange={(bedrooms) =>
            set({
              bedrooms: BEDROOM_OPTIONS.filter((o) => bedrooms.includes(o)),
            })
          }
          options={BEDROOM_OPTIONS.map((o) => ({
            value: o as BedroomOption,
            label: t(`listings.bedroomOption.${o}`),
          }))}
        />
        <Text variant="caption" color="textTertiary">
          {t('listings.bedroomsHint')}
        </Text>
        <Text variant="caption" color="textTertiary">
          {t('listings.parking')}
        </Text>
        <Segmented
          size="sm"
          accessibilityLabel={t('listings.parking')}
          value={filters.parking}
          onChange={(parking) => set({ parking })}
          options={[
            { value: 'any', label: t('listings.parkingAny') },
            { value: 'preferred', label: t('listings.parkingPreferred') },
            { value: 'required', label: t('listings.parkingRequired') },
          ]}
        />
        {filters.parking !== 'any' ? (
          <Text variant="caption" color="textTertiary">
            {filters.parking === 'required' ? t('listings.parkingRequiredHint') : t('listings.parkingPreferredHint')}
          </Text>
        ) : null}
        <SelectField
          label={t('listings.sort')}
          value={filters.sort}
          searchable={false}
          options={LISTING_SORTS.map((s) => ({
            value: s,
            label: t(`listings.sortOption.${s}`),
          }))}
          onChange={(sort) => set({ sort: sort as ListingSort })}
          testID="listings-sort"
        />
      </Section>

      <Section title={t('listings.describeTitle')}>
        <TextField
          label={t('listings.queryLabel')}
          value={query}
          placeholder={t('listings.queryPlaceholder')}
          onChangeText={setQuery}
          onSubmitEditing={applyQuery}
          returnKeyType="search"
          testID="listings-query"
        />
        <Button
          label={t('listings.queryApply')}
          icon="tune"
          variant="secondary"
          size="sm"
          disabled={!query.trim()}
          onPress={applyQuery}
          style={{ alignSelf: 'flex-start' }}
          testID="listings-query-apply"
        />
        {parsed ? (
          <View style={{ gap: spacing.sm }} testID="listings-understood">
            <Text variant="footnote" color="textSecondary">
              {parsed.understood.length ? t('listings.understood') : t('listings.notUnderstood')}
            </Text>
            <View
              style={{
                flexDirection: 'row',
                flexWrap: 'wrap',
                gap: spacing.xs,
              }}
            >
              {understoodLabels(parsed).map((label) => (
                <Badge key={label} label={label} tone="info" />
              ))}
            </View>
          </View>
        ) : null}
      </Section>

      {mode === 'live' && !liveConnected ? null : (
        <Section title={t('listings.results')}>
          {search.isLoading ? (
            <LoadingList />
          ) : search.isError ? (
            <EmptyState
              icon="warning"
              title={t('listings.liveErrorTitle')}
              body={t(`listings.liveError.${liveErrorCodeOf(search.error)}`)}
              actionLabel={t('common.retry')}
              onAction={search.refetch}
              testID="listings-live-error"
            />
          ) : (
            <>
              <Text variant="footnote" color="textSecondary" testID="listings-count">
                {t('listings.resultsCount', {
                  count: search.items.length,
                  total: search.total,
                })}
              </Text>
              {search.missingRates.length ? (
                <Card tone="muted">
                  <Text variant="footnote">
                    {t('listings.missingRate', {
                      pairs: search.missingRates.join(', '),
                    })}
                  </Text>
                  <Button
                    label={t('listings.addRate')}
                    size="sm"
                    variant="secondary"
                    onPress={() => router.push('/exchange-rates')}
                    style={{ alignSelf: 'flex-start', marginTop: spacing.md }}
                  />
                </Card>
              ) : null}
              {search.items.length === 0 ? (
                <EmptyState
                  icon="search"
                  title={t('listings.noResultsTitle')}
                  body={t('listings.noResultsBody')}
                  actionLabel={t('listings.reset')}
                  onAction={() => {
                    reset();
                    setParsed(null);
                  }}
                />
              ) : (
                search.items.map((l) => (
                  <ListingCard
                    key={l.id}
                    listing={l}
                    onPress={() => {
                      track('listing_opened', { mode });
                      router.push({
                        pathname: '/listings/[id]',
                        params: { id: l.id },
                      });
                    }}
                  />
                ))
              )}
            </>
          )}
        </Section>
      )}

      {fromListings.length >= 2 ? (
        <Button
          label={t('listings.compareSaved')}
          icon="compare"
          variant="secondary"
          fullWidth
          onPress={() =>
            router.push({
              pathname: '/compare',
              params: {
                ids: fromListings
                  .slice(0, 2)
                  .map((a) => a.id)
                  .join(','),
              },
            })
          }
          testID="listings-compare"
        />
      ) : null}
    </Screen>
  );
}
