/**
 * "Benzerlerini bul": homes like one listing, from the current search only,
 * so its limits (budget, rooms, city, required parking) still hold. The
 * listing itself and its copies at other sources are left out; another flat
 * in the same building stays in. Ranked by place, rooms, price and size,
 * each with what differs, as far as both sources state it: "Aynı bina · bir
 * kat aşağıda". The listing compared against stays in view above the list.
 * When nothing is similar, the screen names the limit that leaves the homes
 * out and offers the one change that brings some in; the search changes only
 * on tap. Going back returns to the results as they were.
 */
import { Stack, useLocalSearchParams } from 'expo-router';
import { Image } from 'expo-image';
import { useEffect, useMemo } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { NotFoundView } from '@/components/common/StateViews';
import { ExpansionOfferButton } from '@/components/discover/ExpansionOfferButton';
import { ListingFeedCard } from '@/components/discover/ListingFeedCard';
import { ListingGrid } from '@/components/discover/ListingGrid';
import { EmptyState, Icon, Skeleton, Text } from '@/components/ui';
import { areaDigits } from '@/features/listings/area';
import { suggestExpansion } from '@/features/discover/expansion';
import { preferenceChips, roomLayout, type Lang } from '@/features/discover/presentation';
import { seenIdsOf, useSeenListings } from '@/features/discover/seen';
import { similarHomes } from '@/features/discover/similar';
import { listingActions, useCurrentSearch } from '@/features/discover/useCurrentSearch';
import { constraintLabel, similarLine } from '@/features/discover/wording';
import { photoFit, photoSource } from '@/features/listings/photo';
import { useListing } from '@/features/listings/providers';
import { useSavedListings } from '@/features/listings/saved';
import type { Listing } from '@/features/listings/types';
import { askingPriceText } from '@/features/listings/priceText';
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
  const insets = useSafeAreaInsets();
  const lang: Lang = i18n.language === 'tr' ? 'tr' : 'en';
  const savedItems = useSavedListings((s) => s.items);
  const { criteria, results, all, rates, mode } = search;
  const homes = useMemo(() => similarHomes(reference, results), [reference, results]);
  // The listing and its copies are not "similar homes", so a widening must bring in another one.
  const offer = useMemo(
    () => (homes.length ? undefined : suggestExpansion(all, criteria, rates, new Set([reference.id, ...(reference.alsoListedAt ?? []).map((c) => c.id)]))),
    [homes.length, all, criteria, rates, reference],
  );
  const actions = listingActions(mode, 'similar');

  useEffect(() => {
    if (homes.length) useSeenListings.getState().markSeen(seenIdsOf(homes.map((h) => h.listing)));
  }, [homes]);

  const price = askingPriceText(reference, fmt, t);
  const floor =
    reference.floor === undefined
      ? undefined
      : reference.totalFloors
        ? t('discover.card.floorOf', { floor: reference.floor, total: reference.totalFloors })
        : t('discover.card.floor', { floor: reference.floor });
  const facts = [roomLayout(reference, lang), reference.areaSqm ? t('listings.area', { value: fmt.number(reference.areaSqm, areaDigits(reference.areaSqm)) }) : undefined, floor, reference.building].filter(Boolean);
  const kept = preferenceChips(criteria, lang).filter((c) => c.strength !== 'context');
  const photo = reference.photos[0];
  const column = { width: '100%' as const, maxWidth: 760, alignSelf: 'center' as const, paddingHorizontal: spacing.xl - 4 };

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }} testID="similar-screen">
      <Stack.Screen options={{ title: t('discover.similar.title') }} />
      {/* The home compared against stays in view while the list scrolls. */}
      <View style={{ borderBottomWidth: 1, borderBottomColor: colors.border, backgroundColor: colors.background }}>
        <View
          style={[column, { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md }]}
          testID="similar-reference"
          accessible
          accessibilityLabel={[t('discover.similar.reference'), price, reference.neighborhood, ...facts].filter(Boolean).join('. ')}
        >
          <View style={{ width: 72, height: 54, borderRadius: radii.sm, overflow: 'hidden', backgroundColor: colors.surfaceMuted, alignItems: 'center', justifyContent: 'center' }}>
            {photo ? (
              <Image source={photoSource(photo)} contentFit={photoFit(photo)} style={{ width: '100%', height: '100%', backgroundColor: colors.surface }} />
            ) : (
              <Icon name="photo" size={18} color={colors.textTertiary} />
            )}
          </View>
          <View style={{ flex: 1, gap: 1 }}>
            <Text variant="caption" color="textSecondary">
              {t('discover.similar.reference')}
            </Text>
            <Text variant="headline" numberOfLines={1}>
              {[price, reference.neighborhood].filter(Boolean).join(' · ')}
            </Text>
            <Text variant="footnote" color="textSecondary" numberOfLines={1}>
              {facts.join(' · ')}
            </Text>
          </View>
        </View>
      </View>

      <ScrollView contentContainerStyle={[column, { paddingTop: spacing.lg, paddingBottom: insets.bottom + spacing.xxxl, gap: spacing.lg }]} showsVerticalScrollIndicator={false}>
        <View style={{ gap: spacing.xs }}>
          <Text variant="footnote" testID="similar-kept">
            {kept.length ? t('discover.similar.kept', { criteria: kept.map((c) => c.label).join(' · ') }) : t('discover.similar.keptAll')}
          </Text>
          {homes.length ? (
            <Text variant="footnote" color="textSecondary" testID="similar-basis">
              {t('discover.similar.basis')}
            </Text>
          ) : null}
        </View>

        {homes.length ? (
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
                onOpenSource={(url) => actions.openSource(h.listing, url)}
                onToggleSave={() => actions.toggleSave(h.listing)}
                onSimilar={() => actions.similar(h.listing)}
              />
            ))}
          </ListingGrid>
        ) : (
          <View style={{ gap: spacing.md }}>
            <EmptyState
              icon="search"
              title={t('discover.similar.none')}
              body={offer ? t('discover.similar.because', { constraint: constraintLabel(offer, criteria, t, fmt, lang) }) : t('discover.similar.noneBody')}
              testID="similar-empty"
            />
            {offer ? <ExpansionOfferButton offer={offer} testID="similar-expand" /> : null}
          </View>
        )}
      </ScrollView>
    </View>
  );
}
