/**
 * Keşfet, the screen the app opens on.
 *
 * A returning user sees the homes that fit their last search straight away.
 * A first-time user is asked one question, in their own words ("Nasıl bir ev
 * arıyorsunuz?"), with no questionnaire; until then every home for sale in
 * the city is listed. If a search leaves out something essential (the city),
 * the assistant asks for that alone.
 *
 * Top to bottom: the city, a short heading, one compact search field with the
 * microphone, the search as editable chips, where the listings come from, the
 * last exchange with the assistant, then the list. Each home offers
 * "Benzerlerini bul"; below the list, "Başka evler göster" brings homes of
 * the same search the user has not seen. A search with no match offers one
 * specific way to widen it, applied only when tapped. Mortgage and yield
 * tools live on the listing, under "Yatırım analizi".
 */
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { AssistantInput } from '@/components/assistant/AssistantInput';
import { AssistantThread } from '@/components/assistant/AssistantThread';
import { ExpansionOfferButton } from '@/components/discover/ExpansionOfferButton';
import { ListingFeedCard } from '@/components/discover/ListingFeedCard';
import { ListingGrid } from '@/components/discover/ListingGrid';
import { PHOTO_ASPECT } from '@/components/discover/ListingPhoto';
import { PreferenceChips } from '@/components/discover/PreferenceChips';
import { PreferenceSheet } from '@/components/discover/PreferenceSheet';
import { Button, EmptyState, Icon, Screen, Text } from '@/components/ui';
import { countryName } from '@/domain/reference';
import { useAssistantStore } from '@/features/assistant/store';
import { useAssistant } from '@/features/assistant/useAssistant';
import { applySearch } from '@/features/discover/applySearch';
import { suggestExpansion } from '@/features/discover/expansion';
import { type PreferenceField } from '@/features/discover/presentation';
import { isSeen, seenIdsOf, useSeenListings } from '@/features/discover/seen';
import { listingActions } from '@/features/discover/useCurrentSearch';
import { marketById, PILOT_MARKET } from '@/features/listings/markets';
import { METRO_ATTRIBUTION } from '@/features/listings/metro/sofia';
import { liveErrorCodeOf, type LiveSourceErrorCode } from '@/features/listings/providers';
import { useSavedListings } from '@/features/listings/saved';
import { useListingSearchStore } from '@/features/listings/store';
import type { ListingFilters } from '@/features/listings/types';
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
 * The live feed did not answer. Says why, keeps the preferences on screen, and
 * shows sample listings only if the user opens the labelled design preview.
 */
function LiveUnavailable({ code, onRetry }: { readonly code: LiveSourceErrorCode; onRetry(): void }) {
  const { t } = useTranslation();
  const signIn = code === 'signed_out';
  return (
    <EmptyState
      icon="warning"
      title={t('discover.live.errorTitle')}
      body={t('discover.live.errorBody', { reason: t(`listings.liveError.${code}`) })}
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

export default function DiscoverScreen() {
  const { t } = useTranslation();
  const { colors, spacing } = useTheme();
  const locale = useLocale();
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
  const [editing, setEditing] = useState<PreferenceField | undefined>();
  const { criteria, results, shown } = view;
  const market = marketById(criteria.market) ?? PILOT_MARKET;

  const applyPreferences = (next: ListingFilters) => {
    setEditing(undefined);
    applySearch(next, 'chips');
  };

  const order =
    criteria.sort === 'metro_distance' ? t('discover.order.metro_distance') : criteria.parking === 'preferred' ? t('discover.order.parking') : t(`discover.order.${criteria.sort}`);
  const sample = mode === 'demo';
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
        {/* City and saved listings */}
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: -spacing.xs }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }} testID="discover-city">
            <Icon name="location" size={16} color={colors.text} />
            <Text variant="subhead" weight="semibold">
              {t(`markets.${market.id}`)}
            </Text>
            <Text variant="subhead" color="textSecondary">
              {countryName(market.country, locale)}
            </Text>
          </View>
          <Pressable
            onPress={() => router.push('/saved')}
            accessibilityRole="button"
            accessibilityLabel={t('discover.savedListings', { count: savedItems.length })}
            hitSlop={8}
            testID="discover-saved-listings"
            style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 36, minWidth: 36, justifyContent: 'flex-end', opacity: pressed ? 0.6 : 1 })}
          >
            <Icon name={savedItems.length ? 'bookmarkFilled' : 'bookmark'} size={18} color={colors.text} />
            {savedItems.length ? (
              <Text variant="subhead" weight="semibold">
                {savedItems.length}
              </Text>
            ) : null}
          </Pressable>
        </View>

        <Text variant="title1" accessibilityRole="header" style={{ marginTop: -spacing.xs }} testID="discover-heading">
          {firstTime ? t('discover.headingFirst') : t('discover.heading')}
        </Text>

        <AssistantInput
          busy={busy}
          placeholder={firstTime ? t('discover.searchPlaceholderFirst') : undefined}
          onSubmit={(text, input) => void view.submit(text, input)}
        />

        {firstTime ? (
          <View style={{ gap: spacing.xs, marginTop: -spacing.xs }} testID="discover-first">
            <Text variant="footnote" color="textSecondary">
              {t('discover.firstHint')}
            </Text>
            <Pressable
              onPress={() => void view.submit(t('discover.example'), 'text')}
              disabled={busy}
              accessibilityRole="button"
              accessibilityLabel={`${t('discover.tryExample')}: ${t('discover.example')}`}
              hitSlop={6}
              testID="discover-try-example"
              style={({ pressed }) => ({ minHeight: 36, justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}
            >
              <Text variant="footnote" numberOfLines={2}>
                <Text variant="footnote" weight="semibold" style={{ color: colors.accentText }}>
                  {`${t('discover.tryExample')}: `}
                </Text>
                <Text variant="footnote" color="textSecondary">{`“${t('discover.example')}”`}</Text>
              </Text>
            </Pressable>
          </View>
        ) : (
          <PreferenceChips criteria={criteria} changed={changed} onEdit={setEditing} />
        )}

        {sample ? (
          <View
            style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start', paddingVertical: spacing.sm, paddingHorizontal: spacing.md, borderRadius: 10, backgroundColor: colors.surfaceMuted }}
            testID="assistant-demo-notice"
          >
            <Icon name="info" size={15} color={colors.textSecondary} style={{ marginTop: 1 }} />
            <Text variant="caption" color="textSecondary" style={{ flex: 1 }}>
              <Text variant="caption" weight="semibold" color="text">
                {t('discover.preview.title')}
              </Text>
              {` · ${t('discover.preview.body')}`}
            </Text>
          </View>
        ) : null}

        <AssistantThread view={view} />

        {view.isError ? (
          <LiveUnavailable code={liveErrorCodeOf(view.error)} onRetry={view.retry} />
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
            </View>

            {results.length === 0 ? (
              <View style={{ gap: spacing.md }}>
                <EmptyState
                  icon="search"
                  title={t('discover.empty.title')}
                  body={offer ? t('discover.empty.offer') : t('discover.empty.body')}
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
    </Screen>
  );
}
