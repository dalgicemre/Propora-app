/**
 * Where the listings on screen come from, in one line under the search:
 * the fixed example selection (not a live search, with its source, size and
 * date), made-up sample listings, or a live source and when it was read.
 */
import { View } from 'react-native';

import { Icon, Text } from '@/components/ui';
import { sourceName } from '@/features/listings/sourceName';
import type { Listing, ListingSourceKind } from '@/features/listings/types';
import { useFormat } from '@/hooks/useFormat';
import { useTranslation } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';

export function DataStatus({ mode, listings }: { readonly mode: ListingSourceKind; readonly listings: readonly Listing[] }) {
  const { t } = useTranslation();
  const fmt = useFormat();
  const { colors, spacing, radii } = useTheme();
  const fixed = listings.find((l) => l.source.fixedCopy)?.source;
  const latest = listings.reduce<string | undefined>((at, l) => (!at || l.retrievedAt > at ? l.retrievedAt : at), undefined);

  let title: string;
  let body: string;
  if (mode === 'live') {
    title = t('discover.data.liveTitle');
    body = listings[0] && latest ? t('discover.data.liveBody', { source: sourceName(listings[0].source, t), date: fmt.date(latest) }) : '';
  } else if (fixed?.fixedCopy) {
    title = t('discover.data.sampleTitle');
    body = t('discover.data.sampleBody', {
      source: sourceName(fixed, t),
      count: listings.filter((l) => l.source.id === fixed.id).length,
      date: fmt.date(fixed.fixedCopy.copiedOn),
    });
  } else {
    title = t('discover.data.madeUpTitle');
    body = t('discover.data.madeUpBody');
  }

  return (
    <View
      style={{
        flexDirection: 'row',
        gap: spacing.sm,
        alignItems: 'flex-start',
        paddingVertical: spacing.sm,
        paddingHorizontal: spacing.md,
        borderRadius: radii.sm,
        borderLeftWidth: 3,
        borderLeftColor: mode === 'live' ? colors.positive : colors.accent,
        backgroundColor: colors.surfaceMuted,
      }}
      accessible
      accessibilityLabel={[title, body].filter(Boolean).join('. ')}
      testID={mode === 'demo' ? 'assistant-demo-notice' : 'discover-data-status'}
    >
      <Icon name="info" size={15} color={colors.textSecondary} style={{ marginTop: 1 }} />
      <Text variant="caption" color="textSecondary" style={{ flex: 1 }}>
        <Text variant="caption" weight="semibold" color="text">
          {title}
        </Text>
        {body ? ` · ${body}` : ''}
      </Text>
    </View>
  );
}
