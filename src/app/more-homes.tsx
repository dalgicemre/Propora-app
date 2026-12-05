/**
 * "Başka evler göster": the next homes of the same search that the user has
 * not been shown anywhere yet (Keşfet, similar homes, an earlier batch, a
 * listing they opened). No reference home to choose and no filters to type.
 * Each batch is fixed when it is shown, so homes do not jump while the user
 * reads; asking again adds the next batch below. Going back returns to the
 * results where the user left them.
 */
import { router, Stack } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';

import { ExpansionOfferButton } from '@/components/discover/ExpansionOfferButton';
import { ListingFeedCard } from '@/components/discover/ListingFeedCard';
import { ListingGrid } from '@/components/discover/ListingGrid';
import { Button, EmptyState, Screen, Skeleton, Text } from '@/components/ui';
import { PAGE_SIZE } from '@/features/assistant/store';
import { suggestExpansion } from '@/features/discover/expansion';
import { isSeen, seenIdsOf, unseenBatch, useSeenListings } from '@/features/discover/seen';
import { listingActions, useCurrentSearch } from '@/features/discover/useCurrentSearch';
import { liveErrorCodeOf } from '@/features/listings/providers';
import { useSavedListings } from '@/features/listings/saved';
import type { Listing } from '@/features/listings/types';
import { useTranslation } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';

export default function MoreHomesScreen() {
  const { t } = useTranslation();
  const { spacing } = useTheme();
  const search = useCurrentSearch();
  const { criteria, results, all, rates, mode, loading } = search;
  const savedItems = useSavedListings((s) => s.items);
  const seenIds = useSeenListings((s) => s.ids);
  const searchKey = JSON.stringify(criteria);
  /** Batches shown on this screen, for the search they were drawn from. */
  const [state, setState] = useState<{ readonly key: string; readonly batches: readonly (readonly Listing[])[] }>({ key: '', batches: [] });
  const seen = useMemo(() => new Set(seenIds), [seenIds]);
  const ready = !loading && !search.isError;
  // The first batch as soon as the search is loaded, and a fresh one when the search changes here.
  if (ready && state.key !== searchKey) setState({ key: searchKey, batches: [unseenBatch(results, seen, PAGE_SIZE)] });
  const batches = state.key === searchKey ? state.batches : [];
  const shown = batches.flat();
  const shownKey = shown.map((l) => l.id).join(',');
  const actions = listingActions(mode, 'more_homes');

  // Homes on this screen count as seen from now on.
  useEffect(() => {
    if (shown.length) useSeenListings.getState().markSeen(seenIdsOf(shown));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shownKey]);

  /** Seen before, or shown here already (marked a moment later). */
  const excluded = useMemo(() => new Set([...seen, ...seenIdsOf(shown)]), [seen, shown]);
  const left = results.filter((l) => !isSeen(l, excluded)).length;
  const nextBatch = () => setState((s) => ({ key: searchKey, batches: [...s.batches, unseenBatch(results, excluded, PAGE_SIZE)] }));
  const offer = useMemo(() => (left ? undefined : suggestExpansion(all, criteria, rates, excluded)), [left, all, criteria, rates, excluded]);

  if (loading || (ready && state.key !== searchKey)) return <Skeleton height={240} />;

  return (
    <Screen underHeader testID="more-homes-screen">
      <Stack.Screen options={{ title: t('discover.more.title') }} />
      <View style={{ gap: spacing.lg }}>
        <Text variant="footnote" color="textSecondary" testID="more-homes-intro">
          {t('discover.more.intro')}
        </Text>

        {search.isError ? (
          <EmptyState icon="warning" title={t('discover.live.errorTitle')} body={t('discover.live.errorBody', { reason: t(`listings.liveError.${liveErrorCodeOf(search.error)}`) })} actionLabel={t('discover.live.retry')} onAction={search.retry} testID="more-homes-error" />
        ) : null}

        {batches.map((batch, b) =>
          batch.length ? (
            <View key={b} style={{ gap: spacing.lg }} testID={`more-homes-batch-${b + 1}`}>
              <Text variant="subhead" weight="semibold" color="textSecondary">
                {t('discover.more.batch', { count: batch.length })}
              </Text>
              <ListingGrid>
                {batch.map((l) => {
                  const n = shown.indexOf(l) + 1;
                  return (
                    <ListingFeedCard
                      key={l.id}
                      listing={l}
                      testID={`more-result-${n}`}
                      criteria={criteria}
                      saved={savedItems.some((s) => s.listingId === l.id)}
                      onOpen={() => actions.open(l)}
                      onOpenSource={(url) => actions.openSource(l, url)}
                      onToggleSave={() => actions.toggleSave(l)}
                      onSimilar={() => actions.similar(l)}
                    />
                  );
                })}
              </ListingGrid>
            </View>
          ) : null,
        )}

        {left ? (
          <View style={{ gap: spacing.xs }}>
            <Button label={t('discover.more.action')} icon="add" variant="secondary" onPress={nextBatch} testID="more-homes-next" />
            <Text variant="caption" color="textTertiary" align="center">
              {t('discover.more.left', { count: left })}
            </Text>
          </View>
        ) : (
          <View style={{ gap: spacing.md }} testID="more-homes-done">
            <EmptyState icon="checkCircle" title={t('discover.more.done')} body={t('discover.more.doneBody')} />
            {offer ? <ExpansionOfferButton offer={offer} testID="more-homes-expand" /> : null}
            <Button label={t('discover.more.back')} variant="ghost" onPress={() => router.back()} testID="more-homes-back" />
          </View>
        )}
      </View>
    </Screen>
  );
}
