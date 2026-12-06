/**
 * Keşfet, the screen the app opens on: which homes fit my criteria?
 *
 * A returning user sees the homes that fit their last search straight away.
 * A first-time user is asked one question, in their own words ("Nasıl bir ev
 * arıyorsun?"), with no questionnaire; until then every listing is shown. If
 * a search leaves out something essential (the city), the assistant asks for
 * that alone.
 *
 * Top to bottom, so the first home's photo and price fit on a phone screen:
 * the place and Kısa listem, a heading made from the search ("Sofya’da
 * satılık daireler"), one search field with the microphone, the search as
 * chips (max budget and rooms always one tap away, the rest under
 * "Filtreler"), where the listings come from (the fixed example selection is
 * never presented as live), the last exchange, then one column of homes (two
 * on a wide screen). Each home offers "İlanı aç", the shortlist and
 * "Benzerlerini bul". A search with no match names the criterion that rules
 * everything out and offers one specific change, applied only when tapped.
 * Mortgage, yield and portfolio tools are under Araçlar and on the listing.
 */
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { AssistantInput } from '@/components/assistant/AssistantInput';
import { AssistantThread } from '@/components/assistant/AssistantThread';
import { DataStatus, useSourceReportLine } from '@/components/discover/DataStatus';
import { ExpansionOfferButton } from '@/components/discover/ExpansionOfferButton';
import { ListingFeedCard } from '@/components/discover/ListingFeedCard';
import { ListingGrid } from '@/components/discover/ListingGrid';
import { PHOTO_ASPECT } from '@/components/discover/ListingPhoto';
import { PreferenceChips, type CriteriaEditor } from '@/components/discover/PreferenceChips';
import { PlaceSheet } from '@/components/discover/PlaceSheet';
import { PreferenceSheet } from '@/components/discover/PreferenceSheet';
import { Button, EmptyState, Icon, Screen, Text } from '@/components/ui';
import { useAssistantStore } from '@/features/assistant/store';
import { useAssistant } from '@/features/assistant/useAssistant';
import { applyPlace, applySearch } from '@/features/discover/applySearch';
import { suggestExpansion } from '@/features/discover/expansion';
import type { Lang } from '@/features/discover/presentation';
import { isSeen, seenIdsOf, useSeenListings } from '@/features/discover/seen';
import { listingActions } from '@/features/discover/useCurrentSearch';
import { constraintLabel } from '@/features/discover/wording';
import { METRO_ATTRIBUTION } from '@/features/listings/metro/sofia';
import { placeCountry, placeIn, placeLine, placeName, type SearchPlace } from '@/features/listings/places';
import { liveErrorCodeOf, liveErrorSourcesOf, placeCoverage, placesWithListings, type LiveSourceErrorCode } from '@/features/listings/providers';
import { useSavedListings } from '@/features/listings/saved';
import { useListingSearchStore } from '@/features/listings/store';
import type { ListingFilters, ListingSourceKind, SourceReport } from '@/features/listings/types';
import { useFormat } from '@/hooks/useFormat';
import { useLocale } from '@/hooks/useLocale';
import { useTranslation } from '@/i18n';
import { track } from '@/lib/analytics';
import { useSettings } from '@/stores/settings';
import { useTheme } from '@/theme/ThemeProvider';

/** The last search has been read from the device, so a returning user never sees the first-time screen flash. */
function useSearchRestored() {
  const [hydrated, setHydrated] = useState(() => useListingSearchStore.persist.hasHydrated());
  useEffect(() => {
    if (hydrated) return;
    return useListingSearchStore.persist.onFinishHydration(() => setHydrated(true));
  }, [hydrated]);
  return hydrated;
}

/**
 * No live source answered: an outage, not a search with no matches. Says why
 * and how each source answered, keeps the preferences on screen, and shows the
 * demo records only if the user opens them.
 */
function LiveUnavailable({ code, sources, onRetry }: { readonly code: LiveSourceErrorCode; readonly sources: readonly SourceReport[]; onRetry(): void }) {
  const { t } = useTranslation();
  const reportLine = useSourceReportLine();
  const signIn = code === 'signed_out';
  return (
    <EmptyState
      icon="warning"
      title={t('discover.live.errorTitle')}
      body={[t('discover.live.errorBody', { reason: t(`listings.liveError.${code}`) }), ...sources.map(reportLine)].join('\n')}
      actionLabel={signIn ? t('discover.live.signIn') : t('discover.live.retry')}
      onAction={signIn ? () => router.push('/sign-in') : onRetry}
      secondaryLabel={t('discover.live.showPreview')}
      onSecondary={() => {
        useListingSearchStore.getState().setMode('demo');
        track('listing_source_changed', { mode: 'demo', from: 'discover_live_error' });
      }}
      testID="discover-live-error"
    />
  );
}

/**
 * No source covers the place. Says so, keeps the criteria, and offers another
 * place; never fills the gap with listings, prices or photos from elsewhere.
 */
function NoSource({ place, mode, onChange }: { readonly place: SearchPlace; readonly mode: ListingSourceKind; onChange(): void }) {
  const { t, i18n } = useTranslation();
  const locale = useLocale();
  const lang: Lang = i18n.language === 'tr' ? 'tr' : 'en';
  const sourced = placesWithListings(mode);
  const other = sourced[0];
  const where = sourced.map((p) => placeLine(p, lang, locale)).join(', ');
  return (
    <EmptyState
      icon="location"
      title={t('discover.noSource.title', { place: placeName(place, lang, locale) })}
      body={[t('discover.noSource.body'), where ? t('discover.noSource.where', { places: where }) : ''].filter(Boolean).join(' ')}
      actionLabel={t('discover.noSource.change')}
      onAction={onChange}
      secondaryLabel={
        other ? t(placeCoverage(mode, other) === 'live' ? 'discover.noSource.openLive' : 'discover.noSource.openExample', { place: placeName(other, lang, locale) }) : undefined
      }
      onSecondary={other ? () => applyPlace(other) : undefined}
      testID="discover-no-source"
    />
  );
}

export default function DiscoverScreen() {
  const { t, i18n } = useTranslation();
  const fmt = useFormat();
  const { colors, spacing, radii } = useTheme();
  const locale = useLocale();
  const lang: Lang = i18n.language === 'tr' ? 'tr' : 'en';
  const hydrated = useSearchRestored();
  const view = useAssistant();
  const mode = useListingSearchStore((s) => s.mode);
  const seeded = useListingSearchStore((s) => s.seeded);
  const hasSearch = useAssistantStore((s) => s.hasSearch);
  const rates = useSettings((s) => s.fxRates);
  const seenIds = useSeenListings((s) => s.ids);
  const busy = useAssistantStore((s) => s.busy);
  const changed = useAssistantStore((s) => s.changed);
  const selectedId = useAssistantStore((s) => s.selectedId);
  const savedItems = useSavedListings((s) => s.items);
  const [editing, setEditing] = useState<CriteriaEditor | undefined>();
  const [placing, setPlacing] = useState(false);
  const { criteria, results, shown } = view;
  const place = criteria.place;
  const country = placeCountry(place, lang, locale);
  /** Whether any source can show homes at the place in this mode. */
  const coverage = placeCoverage(mode, place);

  const applyPreferences = (next: ListingFilters) => {
    setEditing(undefined);
    applySearch(next, 'chips');
  };

  const order =
    criteria.sort === 'metro_distance' ? t('discover.order.metro_distance') : criteria.parking === 'preferred' ? t('discover.order.parking') : t(`discover.order.${criteria.sort}`);
  const loading = !hydrated || view.loading;
  /** No search yet on this device: ask what they want, and list everything meanwhile. */
  const firstTime = hydrated && !seeded && !hasSearch;
  const actions = listingActions(mode, 'discover');

  // The results of a search count as seen once listed, so "Başka evler göster" brings only homes not shown before.
  // The full city list a first-time visitor sees before saying what they want is not a search, and does not count.
  const shownKey = shown.map((l) => l.id).join(',');
  useEffect(() => {
    if (!loading && !firstTime && shown.length) useSeenListings.getState().markSeen(seenIdsOf(shown));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, firstTime, shownKey]);
  const seen = useMemo(() => new Set(seenIds), [seenIds]);
  const unseen = useMemo(() => results.filter((l) => !isSeen(l, seen)).length, [results, seen]);
  const offer = useMemo(
    () => (loading || firstTime || (results.length && unseen) ? undefined : suggestExpansion(view.everything, criteria, rates, results.length ? seen : undefined)),
    [loading, firstTime, results.length, unseen, view.everything, criteria, rates, seen],
  );

  return (
    <Screen testID="discover-screen">
      <View style={{ gap: spacing.lg }}>
        {/* The place, and the shortlist one tap away */}
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: -spacing.xs }}>
          <Pressable
            onPress={() => setPlacing(true)}
            accessibilityRole="button"
            accessibilityLabel={t('discover.place.a11y', { place: placeLine(place, lang, locale) })}
            hitSlop={4}
            testID="discover-city"
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              gap: spacing.xs,
              flexShrink: 1,
              minHeight: 40,
              paddingRight: spacing.sm,
              opacity: pressed ? 0.6 : 1,
            })}
          >
            <Icon name="location" size={16} color={colors.text} />
            <Text variant="subhead" weight="semibold" numberOfLines={1} style={{ flexShrink: 1 }}>
              {placeName(place, lang, locale)}
            </Text>
            {country ? (
              <Text variant="subhead" color="textSecondary" numberOfLines={1} style={{ flexShrink: 2 }}>
                {country}
              </Text>
            ) : null}
            <Icon name="chevronDown" size={14} color={colors.textSecondary} />
          </Pressable>
          <Pressable
            onPress={() => router.push('/shortlist')}
            accessibilityRole="button"
            accessibilityLabel={t('discover.savedListings', { count: savedItems.length })}
            hitSlop={4}
            testID="discover-saved-listings"
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
              minHeight: 40,
              paddingHorizontal: spacing.sm,
              marginRight: -spacing.sm,
              borderRadius: radii.sm,
              backgroundColor: pressed ? colors.surfaceMuted : 'transparent',
            })}
          >
            <Icon name={savedItems.length ? 'bookmarkFilled' : 'bookmark'} size={18} color={colors.text} />
            <Text variant="subhead" weight="semibold">
              {t('discover.shortlist')}
            </Text>
            {savedItems.length ? (
              <View style={{ minWidth: 20, height: 20, paddingHorizontal: 5, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary }}>
                <Text variant="caption" weight="semibold" style={{ color: colors.onPrimary }} testID="discover-saved-count">
                  {savedItems.length}
                </Text>
              </View>
            ) : null}
          </Pressable>
        </View>

        <Text variant="title1" accessibilityRole="header" style={{ marginTop: -spacing.xs }} testID="discover-heading">
          {t('discover.headline', { city: placeIn(place, lang, locale), homes: t(`discover.homes.${criteria.propertyType ?? 'any'}`) })}
        </Text>

        <AssistantInput busy={busy} placeholder={t('discover.searchPlaceholder')} onSubmit={(text, input) => void view.submit(text, input)} />

        {firstTime ? (
          <Pressable
            onPress={() => void view.submit(t('discover.example'), 'text')}
            disabled={busy}
            accessibilityRole="button"
            accessibilityLabel={`${t('discover.tryExample')}: ${t('discover.example')}`}
            accessibilityHint={t('discover.firstHint')}
            hitSlop={4}
            testID="discover-try-example"
            style={({ pressed }) => ({ minHeight: 40, justifyContent: 'center', marginTop: -spacing.xs, opacity: pressed ? 0.6 : 1 })}
          >
            <Text variant="footnote" numberOfLines={2}>
              <Text variant="footnote" weight="semibold" style={{ color: colors.accentText, textDecorationLine: 'underline' }}>
                {`${t('discover.tryExample')}:`}
              </Text>
              <Text variant="footnote" color="textSecondary">{` “${t('discover.example')}”`}</Text>
            </Text>
          </Pressable>
        ) : null}

        <PreferenceChips criteria={criteria} changed={changed} onEdit={setEditing} />

        {!loading && !view.isError && coverage !== 'none' ? <DataStatus mode={mode} place={place} listings={view.everything} sources={view.sources} /> : null}

        <AssistantThread view={view} />

        {coverage === 'none' && hydrated ? (
          <NoSource place={place} mode={mode} onChange={() => setPlacing(true)} />
        ) : view.isError ? (
          <LiveUnavailable code={liveErrorCodeOf(view.error)} sources={liveErrorSourcesOf(view.error)} onRetry={view.retry} />
        ) : loading ? (
          <View style={{ gap: spacing.md }} accessibilityLiveRegion="polite" accessibilityLabel={t('discover.loading')} testID="discover-loading">
            <View style={{ width: '100%', aspectRatio: PHOTO_ASPECT, borderRadius: 16, backgroundColor: colors.skeleton, alignItems: 'center', justifyContent: 'center' }}>
              <ActivityIndicator color={colors.textSecondary} />
            </View>
            <View style={{ width: '40%', height: 22, borderRadius: 6, backgroundColor: colors.skeleton }} />
            <View style={{ width: '60%', height: 16, borderRadius: 6, backgroundColor: colors.skeleton }} />
          </View>
        ) : (
          <View style={{ gap: spacing.md }} testID="assistant-results">
            <View style={{ gap: 2 }}>
              <Text variant="footnote" color="textSecondary" accessibilityLiveRegion="polite" testID="assistant-results-count">
                {firstTime
                  ? `${t('discover.allListings')} · ${t('discover.count', { count: results.length })}`
                  : `${t('discover.count', { count: results.length })} · ${order}`}
              </Text>
              {criteria.sort === 'metro_distance' ? (
                <Text variant="caption" color="textTertiary" testID="assistant-metro-basis">
                  {`${t('assistant.results.basisMetro')} ${t('assistant.metro.basis', { attribution: METRO_ATTRIBUTION })}`}
                </Text>
              ) : null}
              {view.missingRates.length ? (
                <Text variant="caption" color="warning">
                  {t('listings.missingRate', { pairs: view.missingRates.join(', ') })}
                </Text>
              ) : null}
              {view.unpriced ? (
                <Text variant="caption" color="textTertiary" testID="assistant-unpriced">
                  {t('listings.unpriced', { count: view.unpriced })}
                </Text>
              ) : null}
            </View>

            {results.length === 0 ? (
              <View style={{ gap: spacing.md }}>
                <EmptyState
                  icon="search"
                  title={t('discover.empty.title')}
                  body={[
                    // Every source answered: there is simply nothing that fits, which is not an outage.
                    mode === 'live' && view.sources.length && view.sources.every((s) => s.status === 'ok') ? t('discover.empty.checked') : undefined,
                    offer ? t('discover.empty.because', { constraint: constraintLabel(offer, criteria, t, fmt, lang) }) : t('discover.empty.body'),
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  testID="discover-empty"
                />
                {offer ? <ExpansionOfferButton offer={offer} testID="discover-expand" /> : null}
              </View>
            ) : (
              <View style={{ gap: spacing.xxl }}>
                <ListingGrid>
                  {shown.map((l, i) => (
                    <ListingFeedCard
                      key={l.id}
                      listing={l}
                      position={i + 1}
                      testID={`assistant-result-${i + 1}`}
                      criteria={criteria}
                      selected={l.id === selectedId}
                      saved={savedItems.some((s) => s.listingId === l.id)}
                      onOpen={() => actions.open(l)}
                      onOpenSource={(url) => actions.openSource(l, url)}
                      onToggleSave={() => actions.toggleSave(l)}
                      onSimilar={() => actions.similar(l)}
                    />
                  ))}
                </ListingGrid>
                {unseen ? (
                  <View style={{ gap: spacing.xs }}>
                    <Button
                      label={t('discover.more.action')}
                      icon="add"
                      variant="secondary"
                      onPress={() => {
                        track('more_homes_opened', { mode, unseen });
                        router.push('/more-homes');
                      }}
                      accessibilityHint={t('discover.more.hint')}
                      testID="discover-more-homes"
                    />
                    <Text variant="caption" color="textTertiary" align="center" testID="discover-more-homes-left">
                      {t('discover.more.left', { count: unseen })}
                    </Text>
                  </View>
                ) : (
                  <View style={{ gap: spacing.sm }} testID="discover-all-seen">
                    <Text variant="footnote" color="textSecondary">
                      {`${t('discover.more.done')}. ${t('discover.more.doneBody')}`}
                    </Text>
                    {offer ? <ExpansionOfferButton offer={offer} testID="discover-expand" /> : null}
                  </View>
                )}
              </View>
            )}
          </View>
        )}
      </View>

      <PreferenceSheet field={editing} criteria={criteria} onApply={applyPreferences} onClose={() => setEditing(undefined)} />
      <PlaceSheet
        visible={placing}
        current={place}
        mode={mode}
        onPick={(next) => {
          setPlacing(false);
          applyPlace(next);
        }}
        onClose={() => setPlacing(false)}
      />
    </Screen>
  );
}
