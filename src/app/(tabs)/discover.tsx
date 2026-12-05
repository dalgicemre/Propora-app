/**
 * Discover: the listings that fit the user's saved preferences, first thing.
 *
 * Top to bottom: the city, a short heading, one search field with the
 * microphone, the preferences as chips, where the listings come from, the
 * last exchange with the assistant, then the list itself. A spoken or typed
 * change ("otoparklıları öne al") updates this same list and marks the
 * preference it changed. Mortgage and other tools live on the listing and in
 * the Analyze tab, not here.
 */
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { AssistantInput } from '@/components/assistant/AssistantInput';
import { AssistantThread } from '@/components/assistant/AssistantThread';
import { ListingFeedCard } from '@/components/discover/ListingFeedCard';
import { PHOTO_ASPECT } from '@/components/discover/ListingPhoto';
import { PreferenceChips } from '@/components/discover/PreferenceChips';
import { PreferenceSheet } from '@/components/discover/PreferenceSheet';
import { Button, EmptyState, Icon, Screen, Text } from '@/components/ui';
import { countryName } from '@/domain/reference';
import { useAssistantStore } from '@/features/assistant/store';
import { useAssistant } from '@/features/assistant/useAssistant';
import { changedPreferences, preferenceChips, type Lang, type PreferenceField } from '@/features/discover/presentation';
import { marketById, PILOT_MARKET } from '@/features/listings/markets';
import { METRO_ATTRIBUTION } from '@/features/listings/metro/sofia';
import { liveErrorCodeOf, type LiveSourceErrorCode } from '@/features/listings/providers';
import { useSavedListings } from '@/features/listings/saved';
import { isSamplePreferences, preferencesFromProfile, SAMPLE_PREFERENCES, useListingSearchStore } from '@/features/listings/store';
import type { ListingFilters } from '@/features/listings/types';
import { useLocale } from '@/hooks/useLocale';
import { useTranslation } from '@/i18n';
import { track } from '@/lib/analytics';
import { useProfile } from '@/stores/profile';
import { useSettings } from '@/stores/settings';
import { useTheme } from '@/theme/ThemeProvider';

/** Sets the first preferences once: the profile's when live listings exist, the labelled sample otherwise. */
function useFirstPreferences() {
  const mode = useListingSearchStore((s) => s.mode);
  const seeded = useListingSearchStore((s) => s.seeded);
  const [hydrated, setHydrated] = useState(() => useListingSearchStore.persist.hasHydrated());
  useEffect(() => {
    if (hydrated) return;
    return useListingSearchStore.persist.onFinishHydration(() => setHydrated(true));
  }, [hydrated]);
  useEffect(() => {
    if (!hydrated || seeded) return;
    const store = useListingSearchStore.getState();
    if (mode === 'demo') store.seed(SAMPLE_PREFERENCES);
    else store.seed(preferencesFromProfile(useProfile.getState(), useSettings.getState().reportingCurrency));
  }, [hydrated, seeded, mode]);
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
  const { t, i18n } = useTranslation();
  const { colors, spacing } = useTheme();
  const locale = useLocale();
  const lang: Lang = i18n.language === 'tr' ? 'tr' : 'en';
  const hydrated = useFirstPreferences();
  const view = useAssistant();
  const mode = useListingSearchStore((s) => s.mode);
  const busy = useAssistantStore((s) => s.busy);
  const changed = useAssistantStore((s) => s.changed);
  const selectedId = useAssistantStore((s) => s.selectedId);
  const savedItems = useSavedListings((s) => s.items);
  const [editing, setEditing] = useState<PreferenceField | undefined>();
  const { criteria, results, shown } = view;
  const market = marketById(criteria.market) ?? PILOT_MARKET;

  const applyPreferences = (next: ListingFilters) => {
    const fields = changedPreferences(criteria, next);
    setEditing(undefined);
    if (!fields.length) return;
    useListingSearchStore.getState().replaceFilters(next);
    const assistant = useAssistantStore.getState();
    assistant.setChanged(fields);
    assistant.setSearched();
    track('preference_changed', { fields: fields.join(','), mode });
  };

  const order =
    criteria.sort === 'metro_distance' ? t('discover.order.metro_distance') : criteria.parking === 'preferred' ? t('discover.order.parking') : t(`discover.order.${criteria.sort}`);
  const sample = mode === 'demo';
  const loading = !hydrated || view.loading;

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

        <Text variant="title1" accessibilityRole="header" style={{ marginTop: -spacing.xs }}>
          {preferenceChips(criteria, lang).length ? t('discover.heading') : t('discover.headingAll')}
        </Text>

        <AssistantInput busy={busy} onSubmit={(text, input) => void view.submit(text, input)} />

        <PreferenceChips criteria={criteria} changed={changed} onEdit={setEditing} />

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
              {` · ${isSamplePreferences(criteria) ? t('discover.preview.bodySample') : t('discover.preview.body')}`}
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
                {`${t('discover.count', { count: results.length })} · ${order}`}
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
              <EmptyState icon="search" title={t('discover.empty.title')} body={t('discover.empty.body')} testID="discover-empty" />
            ) : (
              <View style={{ gap: spacing.xxl }}>
                {shown.map((l, i) => (
                  <ListingFeedCard
                    key={l.id}
                    listing={l}
                    position={i + 1}
                    criteria={criteria}
                    selected={l.id === selectedId}
                    saved={savedItems.some((s) => s.listingId === l.id)}
                    onOpen={() => {
                      useAssistantStore.getState().select(l.id);
                      track('listing_opened', { mode, from: 'discover' });
                      router.push({ pathname: '/listings/[id]', params: { id: l.id } });
                    }}
                    onToggleSave={() => {
                      const saved = useSavedListings.getState();
                      if (saved.isSaved(l.id)) saved.remove(l.id);
                      else if (saved.save(l)) track('listing_saved', { mode, from: 'discover' });
                    }}
                  />
                ))}
                {results.length > shown.length ? (
                  <Button
                    label={t('discover.showMore', { count: Math.min(results.length - shown.length, 10) })}
                    variant="secondary"
                    onPress={useAssistantStore.getState().showMore}
                    testID="assistant-show-more"
                  />
                ) : null}
              </View>
            )}
          </View>
        )}
      </View>

      <PreferenceSheet field={editing} criteria={criteria} onApply={applyPreferences} onClose={() => setEditing(undefined)} />
    </Screen>
  );
}
