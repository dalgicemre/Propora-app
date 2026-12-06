/**
 * Where the listings on screen come from, under the search.
 *
 * - Live: one line per source and city: how many current listings it gave and
 *   when it was last checked, or that it did not answer. When a source failed
 *   or is served from its last successful check, the heading says the
 *   coverage is partial, so a short list is never read as the whole market.
 * - Demo: the fixed example selection (not a live search, with its source,
 *   size and copy date), or made-up sample listings.
 *
 * The switch between live search and the demo records is here, in words: the
 * demo records are never shown without the user choosing them.
 */
import { Pressable, View } from 'react-native';

import { Text } from '@/components/ui';
import { placeName, type SearchPlace } from '@/features/listings/places';
import { hasLiveSource } from '@/features/listings/providers';
import { reportSourceName, sourceName } from '@/features/listings/sourceName';
import { useListingSearchStore } from '@/features/listings/store';
import type { Listing, ListingSourceKind, SourceReport } from '@/features/listings/types';
import { useFormat } from '@/hooks/useFormat';
import { useTranslation } from '@/i18n';
import { track } from '@/lib/analytics';
import { useTheme } from '@/theme/ThemeProvider';

export interface DataStatusProps {
  readonly mode: ListingSourceKind;
  readonly place: SearchPlace;
  readonly listings: readonly Listing[];
  readonly sources?: readonly SourceReport[];
}

/** One live source's answer, in a sentence. */
export function useSourceReportLine() {
  const { t, i18n } = useTranslation();
  const fmt = useFormat();
  const lang = i18n.language === 'tr' ? 'tr' : 'en';
  return (s: SourceReport) => {
    const source = reportSourceName(s, t);
    const city = placeName({ city: s.city, country: 'BG' }, lang, fmt.locale);
    if (s.status === 'failed') return t('discover.data.sourceFailed', { source, city });
    const time = s.checkedAt ? fmt.dateTime(s.checkedAt) : '';
    if (s.status === 'stale') return t('discover.data.sourceStale', { source, city, time });
    return t('discover.data.sourceOk', { source, city, count: s.count, time });
  };
}

export function DataStatus({ mode, place, listings, sources = [] }: DataStatusProps) {
  const { t } = useTranslation();
  const fmt = useFormat();
  const { colors, spacing } = useTheme();
  const reportLine = useSourceReportLine();
  const fixed = listings.find((l) => l.source.fixedCopy)?.source;
  const latest = listings.reduce<string | undefined>((at, l) => (!at || l.retrievedAt > at ? l.retrievedAt : at), undefined);
  const partial = sources.some((s) => s.status !== 'ok');

  let title: string;
  let lines: string[];
  if (mode === 'live') {
    title = partial ? t('discover.data.partialTitle') : t('discover.data.liveTitle');
    lines = sources.length
      ? sources.map(reportLine)
      : listings[0] && latest
        ? [t('discover.data.liveBody', { source: sourceName(listings[0].source, t), date: fmt.dateTime(latest) })]
        : [];
  } else if (fixed?.fixedCopy) {
    title = t('discover.data.sampleTitle');
    lines = [
      t('discover.data.sampleBody', {
        source: sourceName(fixed, t),
        count: listings.filter((l) => l.source.id === fixed.id).length,
        date: fmt.date(fixed.fixedCopy.copiedOn),
      }),
    ];
  } else {
    title = t('discover.data.madeUpTitle');
    lines = [t('discover.data.madeUpBody')];
  }

  // Live search and the demo records, one tap apart, never mixed.
  const switchTo: ListingSourceKind | undefined = mode === 'live' ? 'demo' : hasLiveSource(place) ? 'live' : undefined;
  const switchLabel = switchTo === 'demo' ? t('discover.data.showDemo') : switchTo === 'live' ? t('discover.data.showLive') : undefined;

  return (
    <View
      style={{
        gap: 2,
        paddingVertical: 2,
        paddingLeft: spacing.sm,
        borderLeftWidth: 3,
        borderLeftColor: mode === 'live' ? (partial ? colors.warning : colors.positive) : colors.accent,
      }}
      testID={mode === 'demo' ? 'assistant-demo-notice' : 'discover-data-status'}
    >
      <View accessible accessibilityLabel={[title, ...lines].join('. ')}>
        <Text variant="caption" weight="semibold" color="text" testID="discover-data-title">
          {title}
        </Text>
        {lines.map((line, i) => (
          <Text key={i} variant="caption" color={mode === 'live' && sources[i]?.status === 'failed' ? 'warning' : 'textSecondary'} testID={`discover-data-source-${i + 1}`}>
            {line}
          </Text>
        ))}
      </View>
      {switchTo && switchLabel ? (
        <Pressable
          onPress={() => {
            useListingSearchStore.getState().setMode(switchTo);
            track('listing_source_changed', { mode: switchTo, from: 'discover_status' });
          }}
          accessibilityRole="button"
          hitSlop={8}
          testID={`discover-switch-${switchTo}`}
          style={({ pressed }) => ({ alignSelf: 'flex-start', minHeight: 32, justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}
        >
          <Text variant="caption" weight="semibold" style={{ color: colors.accentText, textDecorationLine: 'underline' }}>
            {switchLabel}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}
