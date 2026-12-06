/**
 * Listings side by side, each under the number it had in the list. Every
 * figure is the listing's own or the app's calculation; a missing value says
 * "Unknown" and a rent without enough comparables says so.
 */
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { Badge, Card, Text, type BadgeTone } from '@/components/ui';
import { areaDigits } from '@/features/listings/area';
import { useAssistantStore } from '@/features/assistant/store';
import { parkingStatus, pricePerSqm, type ParkingStatus } from '@/features/listings/filter';
import { useMetroLabel } from '@/features/listings/metro/useMetroLabel';
import { DEFAULT_VACANCY, estimateRent, listingYields } from '@/features/listings/rentEvidence';
import type { Listing, RentalListing } from '@/features/listings/types';
import { askingPriceText } from '@/features/listings/priceText';
import { useFormat } from '@/hooks/useFormat';
import { useTranslation } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';

const PARKING_TONE: Readonly<Record<ParkingStatus, BadgeTone>> = { confirmed: 'positive', none: 'negative', unknown: 'neutral' };


interface Item {
  readonly listing: Listing;
  readonly position?: number;
}

export function CompareCard({ items, rentals }: { readonly items: readonly Item[]; readonly rentals: readonly RentalListing[] }) {
  const { t } = useTranslation();
  const fmt = useFormat();
  const { colors, spacing } = useTheme();
  const assumptions = useAssistantStore((s) => s.assumptions);
  const unknown = t('assistant.compare.unknown');

  const columns = items.map(({ listing, position }) => {
    const evidence = estimateRent(listing, rentals);
    const a = assumptions[listing.id] ?? {};
    const rent = a.monthlyRent ?? (evidence.kind === 'estimate' ? evidence.monthlyRent.toString() : undefined);
    const y = rent ? listingYields(listing, { monthlyRent: rent, vacancyRate: a.vacancyRate ?? DEFAULT_VACANCY }) : undefined;
    const perSqm = pricePerSqm(listing);
    // A rent is in the listing's currency (or its evidence's); without either it is not shown as money.
    const rentCurrency = evidence.kind === 'estimate' ? evidence.currency : listing.currency;
    return {
      key: listing.id,
      listing,
      position,
      price: askingPriceText(listing, fmt, t),
      area: listing.areaSqm ? t('listings.area', { value: fmt.number(listing.areaSqm, areaDigits(listing.areaSqm)) }) : unknown,
      perSqm: perSqm && listing.currency ? fmt.money(perSqm.toFixed(0), listing.currency, { wholeUnits: true }) : unknown,
      size: [
        listing.bedrooms === undefined
          ? undefined
          : listing.bedrooms === 0
            ? t('listings.studio')
            : t('listings.bedroomsCount', { count: listing.bedrooms }),
        listing.roomDescription ? `“${listing.roomDescription}”` : undefined,
      ]
        .filter(Boolean)
        .join(' · ') || unknown,
      neighborhood: listing.neighborhood ?? unknown,
      parking: parkingStatus(listing),
      rent: rent && rentCurrency
        ? `${t('assistant.rent.perMonth', { value: fmt.money(rent, rentCurrency, { wholeUnits: true }) })}${a.monthlyRent ? ` (${t('assistant.yields.sourceUser')})` : ''}`
        : t('assistant.compare.notEnough'),
      gross: y?.grossYield.ok ? fmt.percent(y.grossYield.value) : t('assistant.compare.notEnough'),
    };
  });

  const rows: readonly { readonly label: string; readonly values: readonly string[] }[] = [
    { label: t('assistant.compare.price'), values: columns.map((c) => c.price) },
    { label: t('assistant.compare.area'), values: columns.map((c) => c.area) },
    { label: t('assistant.compare.pricePerSqm'), values: columns.map((c) => c.perSqm) },
    { label: t('assistant.compare.size'), values: columns.map((c) => c.size) },
    { label: t('assistant.compare.neighborhood'), values: columns.map((c) => c.neighborhood) },
    { label: t('assistant.compare.rent'), values: columns.map((c) => c.rent) },
    { label: t('assistant.compare.grossYield'), values: columns.map((c) => c.gross) },
  ];

  return (
    <Card testID="compare-card">
      <Text variant="headline">{t('assistant.compare.title')}</Text>
      <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md }}>
        {columns.map((c) => (
          <Pressable
            key={c.key}
            style={{ flex: 1, gap: 2 }}
            accessibilityRole="link"
            accessibilityLabel={c.position ? t('assistant.compare.open', { position: c.position }) : c.listing.title}
            onPress={() => router.push({ pathname: '/listings/[id]', params: { id: c.listing.id } })}
          >
            <Text variant="headline">{c.position ? t('assistant.results.position', { position: c.position }) : '•'}</Text>
            <Text variant="caption" color="textSecondary" numberOfLines={3}>
              {c.listing.title}
            </Text>
            {c.listing.source.kind === 'demo' ? <Badge label={t('listings.demoBadge')} tone="warning" /> : null}
          </Pressable>
        ))}
      </View>
      {rows.map((row) => (
        <View key={row.label} style={{ marginTop: spacing.sm, paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border }}>
          <Text variant="caption" color="textTertiary">
            {row.label}
          </Text>
          <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: 2 }}>
            {row.values.map((v, i) => (
              <Text key={columns[i]?.key ?? i} variant="footnote" style={{ flex: 1 }}>
                {v}
              </Text>
            ))}
          </View>
        </View>
      ))}
      <CompareFacts columns={columns} />
    </Card>
  );
}

/** Parking and metro, which need a badge or a hook per listing. */
function CompareFacts({ columns }: { readonly columns: readonly { key: string; listing: Listing; parking: ReturnType<typeof parkingStatus> }[] }) {
  const { t } = useTranslation();
  const { colors, spacing } = useTheme();
  return (
    <>
      <View style={{ marginTop: spacing.sm, paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border }}>
        <Text variant="caption" color="textTertiary">
          {t('assistant.compare.parking')}
        </Text>
        <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: 2 }}>
          {columns.map((c) => (
            <View key={c.key} style={{ flex: 1 }}>
              <Badge label={t(`assistant.parkingStatus.${c.parking}`)} tone={PARKING_TONE[c.parking]} />
            </View>
          ))}
        </View>
      </View>
      <View style={{ marginTop: spacing.sm, paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border }}>
        <Text variant="caption" color="textTertiary">
          {t('assistant.compare.metro')}
        </Text>
        <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: 2 }}>
          {columns.map((c) => (
            <MetroCell key={c.key} listing={c.listing} />
          ))}
        </View>
      </View>
    </>
  );
}

function MetroCell({ listing }: { readonly listing: Listing }) {
  const { t } = useTranslation();
  const label = useMetroLabel(listing) ?? t('assistant.compare.unknown');
  return (
    <Text variant="footnote" style={{ flex: 1 }}>
      {label}
    </Text>
  );
}
