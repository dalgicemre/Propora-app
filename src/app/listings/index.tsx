/**
 * Property search at any place. Plain filters come first; a sentence can
 * also set them, and the filters it read are shown so the user can check and
 * change them. Demo and live listings are separate modes and never mixed.
 * Where no source covers the place, the screen says so and offers a manual
 * analysis; it never shows listings from somewhere else.
 *
 * Params: city and/or country (ISO code), to open the search at a place.
 */
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { LoadingList } from '@/components/common/StateViews';
import { PlaceSheet } from '@/components/discover/PlaceSheet';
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
import { PROPERTY_TYPES, type PropertyType } from '@/domain/types';
import { placeLine, placeName, type SearchPlace } from '@/features/listings/places';
import { hasLiveSource, liveErrorCodeOf, placeCoverage, useListingSearch } from '@/features/listings/providers';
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
  const params = useLocalSearchParams<{ city?: string; country?: string }>();
  const openPlace = useListingSearchStore((s) => s.openPlace);
  const country = params.country && /^[A-Za-z]{2}$/.test(params.country) ? params.country.toUpperCase() : undefined;
  const city = params.city?.trim().slice(0, 60) || undefined;

  useEffect(() => {
    if (city || country) openPlace({ city, country });
  }, [city, country, openPlace]);

  return <ListingSearch />;
}

function ListingSearch() {
  const { t, i18n } = useTranslation();
  const { colors, radii, spacing } = useTheme();
  const locale = useLocale();
  const lang = i18n.language === 'tr' ? 'tr' : 'en';
  const fmt = useFormat();
  const currencyOptions = useCurrencyOptions();
  const analyses = useAnalyses();
  const { mode, filters, query, setMode, setFilters, applyInferred, setQuery, reset, openPlace } = useListingSearchStore();
  const [parsed, setParsed] = useState<ParsedListingQuery | null>(null);
  const search = useListingSearch(mode, filters);
  const [placing, setPlacing] = useState(false);
  const place: SearchPlace = filters.place;
  const placeTitle = placeLine(place, lang, locale);
  const liveConnected = hasLiveSource(place);
  const coverage = placeCoverage(mode, place);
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
        case 'place':
          return `${t('listings.city')}: ${f.place ? placeLine(f.place, lang, locale) : ''}`;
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
        <Text variant="title2">{placeTitle}</Text>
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

        {coverage === 'none' ? (
          <Card testID="listings-no-source">
            <Text variant="headline">{t('discover.noSource.title', { place: placeName(place, lang, locale) })}</Text>
            <Text variant="footnote" color="textSecondary" style={{ marginTop: spacing.xs }}>
              {`${t('discover.noSource.body')} ${t('listings.noSourceAnalyze', { place: placeName(place, lang, locale) })}`}
            </Text>
            <Button
              label={t('listings.analyzeManually')}
              variant="secondary"
              size="sm"
              onPress={() => router.push({ pathname: '/analysis/edit', params: place.country ? { country: place.country } : {} })}
              style={{ alignSelf: 'flex-start', marginTop: spacing.md }}
              testID="listings-analyze-manually"
            />
          </Card>
        ) : mode === 'live' && !liveConnected ? (
          <Card testID="listings-live-unavailable">
            <Text variant="headline">{t('listings.liveNotConnectedTitle')}</Text>
            <Text variant="footnote" color="textSecondary" style={{ marginTop: spacing.xs }}>
              {t('listings.liveNotConnectedBody', { place: placeName(place, lang, locale) })}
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
        <Text variant="caption" color="textTertiary">
          {t('listings.city')}
        </Text>
        <Pressable
          onPress={() => setPlacing(true)}
          accessibilityRole="button"
          accessibilityLabel={t('discover.place.a11y', { place: placeTitle })}
          testID="listings-city"
          style={({ pressed }) => ({
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.sm,
            minHeight: 48,
            paddingHorizontal: spacing.md,
            borderRadius: radii.md,
            borderWidth: 1,
            borderColor: colors.border,
            backgroundColor: pressed ? colors.surfaceMuted : colors.surface,
          })}
        >
          <Icon name="location" size={18} color={colors.textSecondary} />
          <Text variant="body" numberOfLines={1} style={{ flex: 1 }}>
            {placeTitle}
          </Text>
          <Icon name="chevronDown" size={16} color={colors.textSecondary} />
        </Pressable>
        <PlaceSheet
          visible={placing}
          current={place}
          mode={mode}
          onPick={(next) => {
            setPlacing(false);
            openPlace(next);
          }}
          onClose={() => setPlacing(false)}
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
              {search.unpriced ? (
                <Text variant="caption" color="textTertiary" testID="listings-unpriced">
                  {t('listings.unpriced', { count: search.unpriced })}
                </Text>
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
