/**
 * Kısa listem: the homes the user saved from Keşfet, similar homes or a
 * listing, one list kept on this device. Two of them are picked for the
 * comparison report; the two saved last are picked until the user changes it.
 */
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { ShortlistRow } from '@/components/shortlist/ShortlistRow';
import { Button, Card, EmptyState, ListRow, Screen, Section, Text } from '@/components/ui';
import { openListingSource } from '@/features/discover/useCurrentSearch';
import { useSavedListings } from '@/features/listings/saved';
import { useListingSearchStore } from '@/features/listings/store';
import { useTranslation } from '@/i18n';
import { track } from '@/lib/analytics';
import { useTheme } from '@/theme/ThemeProvider';

export default function ShortlistScreen() {
  const { t } = useTranslation();
  const { spacing } = useTheme();
  const items = useSavedListings((s) => s.items);
  const remove = useSavedListings((s) => s.remove);
  const mode = useListingSearchStore((s) => s.mode);
  const [chosen, setChosen] = useState<readonly string[] | undefined>(undefined);
  // Until the user picks, the two saved last; a home taken off the list is no longer picked.
  const picks = (chosen ?? items.slice(0, 2).map((s) => s.listingId)).filter((id) => items.some((s) => s.listingId === id));

  const togglePick = (id: string) => {
    if (picks.includes(id)) setChosen(picks.filter((x) => x !== id));
    // A third pick replaces the one picked first, so two stay picked.
    else setChosen(picks.length >= 2 ? [picks[1]!, id] : [...picks, id]);
  };

  const openReport = () => {
    if (picks.length !== 2) return;
    track('comparison_report_opened', { mode, from: 'shortlist' });
    router.push({ pathname: '/report', params: { a: picks[0]!, b: picks[1]! } });
  };

  const footer =
    items.length >= 2 ? (
      <View style={{ gap: spacing.sm }}>
        <Text variant="footnote" color="textSecondary" accessibilityLiveRegion="polite" testID="shortlist-picked">
          {picks.length === 2 ? t('shortlist.picked', { count: picks.length }) : t('shortlist.pickTwo')}
        </Text>
        <Button
          label={t('shortlist.compare')}
          icon="compare"
          onPress={openReport}
          disabled={picks.length !== 2}
          accessibilityHint={t('shortlist.compareHint')}
          fullWidth
          testID="shortlist-compare"
        />
      </View>
    ) : undefined;

  return (
    <Screen
      title={t('shortlist.title')}
      subtitle={items.length ? t('shortlist.intro', { count: items.length }) : undefined}
      footer={footer}
      testID="shortlist-screen"
    >
      {items.length === 0 ? (
        <EmptyState
          icon="bookmark"
          title={t('shortlist.emptyTitle')}
          body={t('shortlist.emptyBody')}
          actionLabel={t('shortlist.emptyAction')}
          onAction={() => router.navigate('/')}
          testID="shortlist-empty"
        />
      ) : (
        <View testID="shortlist-items">
          {items.map((item, i) => (
            <ShortlistRow
              key={item.listingId}
              item={item}
              picked={picks.includes(item.listingId)}
              divider={i < items.length - 1}
              onTogglePick={() => togglePick(item.listingId)}
              onOpen={() => router.push({ pathname: '/listings/[id]', params: { id: item.listingId } })}
              onOpenSource={(url) => {
                track('listing_source_opened', { mode, from: 'shortlist' });
                openListingSource(url);
              }}
              onRemove={() => remove(item.listingId)}
            />
          ))}
        </View>
      )}

      <Section>
        <Card padded={false} style={{ paddingHorizontal: spacing.lg }}>
          <ListRow icon="analyze" title={t('shortlist.analyses')} subtitle={t('shortlist.analysesHint')} onPress={() => router.push('/saved')} divider={false} />
        </Card>
      </Section>
    </Screen>
  );
}
