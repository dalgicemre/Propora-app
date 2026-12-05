/**
 * "Benzerlerini bul": homes like one listing, from the current search only,
 * ranked by neighbourhood, price, size and bedrooms, each with one line on
 * how it differs. Going back returns to the list exactly where it was.
 */
import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo } from 'react';
import { View } from 'react-native';

import { NotFoundView } from '@/components/common/StateViews';
import { ExpansionOfferButton } from '@/components/discover/ExpansionOfferButton';
import { ListingFeedCard } from '@/components/discover/ListingFeedCard';
import { ListingGrid } from '@/components/discover/ListingGrid';
import { EmptyState, Screen, Skeleton, Text } from '@/components/ui';
import { suggestExpansion } from '@/features/discover/expansion';
import { roomLayout, type Lang } from '@/features/discover/presentation';
import { seenIdsOf, useSeenListings } from '@/features/discover/seen';
import { similarHomes } from '@/features/discover/similar';
import { listingActions, useCurrentSearch } from '@/features/discover/useCurrentSearch';
import { similarLine } from '@/features/discover/wording';
import { useListing } from '@/features/listings/providers';
import { useSavedListings } from '@/features/listings/saved';
import type { Listing } from '@/features/listings/types';
import { useFormat } from '@/hooks/useFormat';
import { useTranslation } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';

export default function SimilarHomesScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const search = useCurrentSearch();
  const inSearch = search.all.find((l) => l.id === id);
  // A listing opened from elsewhere (saved, an earlier search) is read on its own.
  const single = useListing(inSearch ? undefined : id);
  const ref = inSearch ?? single.data;
  if (search.loading || (!inSearch && single.isLoading)) return <Skeleton height={240} />;
  if (!ref) return <NotFoundView />;
  return <SimilarHomes reference={ref} search={search} />;
}

function SimilarHomes({ reference, search }: { readonly reference: Listing; readonly search: ReturnType<typeof useCurrentSearch> }) {
  const { t, i18n } = useTranslation();
  const fmt = useFormat();
  const { colors, spacing, radii } = useTheme();
  const lang: Lang = i18n.language === 'tr' ? 'tr' : 'en';
  const savedItems = useSavedListings((s) => s.items);
  const { criteria, results, all, rates, mode } = search;
  const homes = useMemo(() => similarHomes(reference, results), [reference, results]);
  const offer = useMemo(() => (homes.length ? undefined : suggestExpansion(all, criteria, rates)), [homes.length, all, criteria, rates]);
  const actions = listingActions(mode, 'similar');

  useEffect(() => {
    if (homes.length) useSeenListings.getState().markSeen(seenIdsOf(homes.map((h) => h.listing)));
  }, [homes]);

  const facts = [
    roomLayout(reference, lang),
    reference.areaSqm ? t('listings.area', { value: fmt.number(reference.areaSqm) }) : undefined,
  ].filter(Boolean);

  return (
    <Screen underHeader testID="similar-screen">
      <Stack.Screen options={{ title: t('discover.similar.title') }} />
      <View style={{ gap: spacing.lg }}>
        <View
          style={{ gap: 2, padding: spacing.md, borderRadius: radii.md, backgroundColor: colors.surfaceMuted }}
          testID="similar-reference"
          accessible
          accessibilityLabel={[t('discover.similar.reference'), reference.neighborhood, fmt.money(reference.price, reference.currency, { wholeUnits: true }), ...facts].filter(Boolean).join('. ')}
        >
          <Text variant="caption" color="textSecondary">
            {t('discover.similar.reference')}
          </Text>
          <Text variant="headline">
            {[reference.neighborhood, fmt.money(reference.price, reference.currency, { wholeUnits: true })].filter(Boolean).join(' · ')}
          </Text>
          <Text variant="footnote" color="textSecondary">
            {facts.join(' · ')}
          </Text>
        </View>

        {homes.length ? (
          <>
            <Text variant="footnote" color="textSecondary" testID="similar-basis">
              {t('discover.similar.basis')}
            </Text>
            <ListingGrid>
              {homes.map((h, i) => (
                <ListingFeedCard
                  key={h.listing.id}
                  listing={h.listing}
                  testID={`similar-result-${i + 1}`}
                  criteria={criteria}
                  saved={savedItems.some((s) => s.listingId === h.listing.id)}
                  note={similarLine(h, t, fmt)}
                  onOpen={() => actions.open(h.listing)}
                  onToggleSave={() => actions.toggleSave(h.listing)}
                  onSimilar={() => actions.similar(h.listing)}
                />
              ))}
            </ListingGrid>
          </>
        ) : (
          <View style={{ gap: spacing.md }}>
            <EmptyState icon="search" title={t('discover.similar.none')} body={t('discover.similar.noneBody')} testID="similar-empty" />
            {offer ? <ExpansionOfferButton offer={offer} testID="similar-expand" /> : null}
          </View>
        )}
      </View>
    </Screen>
  );
}
