/**
 * What a rent estimate rests on: the comparable asking rents themselves
 * (with links and dates where the source gives them), how they were
 * combined, and what is missing when there are too few. Below it, gross and
 * net yield from the finance engine with every assumption shown and editable.
 *
 * Nothing here is invented: no comparable, no estimate without enough of
 * them, and no net yield until the user gives running costs.
 */
import { router } from 'expo-router';
import type { TFunction } from 'i18next';
import * as WebBrowser from 'expo-web-browser';
import { View } from 'react-native';

import { KeyValue } from '@/components/common/KeyValue';
import { Badge, Button, Card, Icon, NumberField, Text } from '@/components/ui';
import { areaDigits } from '@/features/listings/area';
import { analysisHref } from '@/features/assistant/analysisLink';
import { useAssistantStore } from '@/features/assistant/store';
import {
  DEFAULT_VACANCY,
  estimateRent,
  listingYields,
  MIN_COMPARABLES,
  type RentComparable,
  type RentEvidence,
} from '@/features/listings/rentEvidence';
import type { Listing, RentalListing } from '@/features/listings/types';
import { useFormat } from '@/hooks/useFormat';
import { useTranslation } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';

export function itemLabel(listing: Listing, position: number | undefined, t: TFunction): string {
  return position ? t('assistant.reply.ref', { position, title: listing.title }) : listing.title;
}

export function RentEvidenceCard({
  listing,
  position,
  rentals,
}: {
  readonly listing: Listing;
  readonly position?: number;
  readonly rentals: readonly RentalListing[];
}) {
  const { t } = useTranslation();
  const fmt = useFormat();
  const { colors, spacing } = useTheme();
  const evidence = estimateRent(listing, rentals);
  const currency = evidence.kind === 'estimate' ? evidence.currency : listing.currency;
  // Without a currency (a listing that states no price, and no estimate), amounts are not shown as money.
  const money = (v: { toString(): string }) => (currency ? fmt.money(v.toString(), currency, { wholeUnits: true }) : v.toString());
  const bedroomsText =
    evidence.basis.bedrooms === undefined
      ? t('assistant.rent.bedroomsAny')
      : evidence.basis.bedrooms === 0
        ? t('listings.studio')
        : t('listings.bedroomsCount', { count: evidence.basis.bedrooms });
  const areaText = evidence.basis.areaRange
    ? t('assistant.rent.basisArea', {
        low: fmt.number(evidence.basis.areaRange[0].toNumber()),
        high: fmt.number(evidence.basis.areaRange[1].toNumber()),
      })
    : '';

  return (
    <Card testID={`rent-card-${position ?? 'selected'}`}>
      <Text variant="headline">{t('assistant.rent.title', { item: itemLabel(listing, position, t) })}</Text>

      {evidence.kind === 'estimate' ? (
        <View style={{ marginTop: spacing.md, gap: spacing.xs }} testID="rent-estimate">
          <Text variant="caption" color="textSecondary">
            {t('assistant.rent.estimate')}
          </Text>
          <Text variant="figureM">{t('assistant.rent.perMonth', { value: money(evidence.monthlyRent) })}</Text>
          <Text variant="footnote" color="textSecondary">
            {t('assistant.rent.range', { low: money(evidence.low), high: money(evidence.high) })}
          </Text>
          <Text variant="footnote">
            {evidence.method === 'per_sqm'
              ? t('assistant.rent.method_per_sqm', { count: evidence.comparables.length, area: fmt.number(listing.areaSqm ?? '0') })
              : t('assistant.rent.method_median_rent', { count: evidence.comparables.length })}
          </Text>
        </View>
      ) : (
        <View style={{ marginTop: spacing.md, gap: spacing.xs }} testID="rent-insufficient">
          <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'center' }}>
            <Icon name="warning" size={16} color={colors.warning} />
            <Text variant="subhead">{t('assistant.rent.insufficientTitle')}</Text>
          </View>
          {evidence.missing.map((m) => (
            <Text key={m} variant="footnote">
              {'• '}
              {t(`assistant.rent.missing.${m}`, {
                count: evidence.comparables.length,
                bedrooms: bedroomsText,
                neighborhood: listing.neighborhood ?? '',
                min: MIN_COMPARABLES,
              })}
            </Text>
          ))}
          <Text variant="footnote" color="textSecondary">
            {t('assistant.rent.noEstimate')}
          </Text>
        </View>
      )}

      {listing.neighborhood ? (
        <Text variant="footnote" color="textSecondary" style={{ marginTop: spacing.sm }}>
          {t('assistant.rent.basis', { bedrooms: bedroomsText, neighborhood: listing.neighborhood, area: areaText })}
        </Text>
      ) : null}

      <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start', marginTop: spacing.sm }}>
        <Icon name="info" size={14} color={colors.textTertiary} style={{ marginTop: 2 }} />
        <Text variant="caption" color="textSecondary" style={{ flex: 1 }} testID="rent-asking-note">
          {t('assistant.rent.asking')}
        </Text>
      </View>
      {evidence.basis.sourceKind === 'demo' ? (
        <View style={{ marginTop: spacing.sm }}>
          <Badge label={t('assistant.rent.demo')} tone="warning" />
        </View>
      ) : null}

      {evidence.comparables.length ? (
        <View style={{ marginTop: spacing.md, gap: spacing.sm }} testID="rent-comparables">
          <Text variant="overline" color="textSecondary">
            {t('assistant.rent.comparables')}
          </Text>
          {evidence.comparables.map((c) => (
            <ComparableRow key={c.rental.id} comparable={c} />
          ))}
        </View>
      ) : null}

      <YieldsPanel listing={listing} evidence={evidence} />
    </Card>
  );
}

function ComparableRow({ comparable }: { readonly comparable: RentComparable }) {
  const { t } = useTranslation();
  const fmt = useFormat();
  const { colors, spacing } = useTheme();
  const r = comparable.rental;
  const url = r.url;
  const facts = [
    r.areaSqm ? t('listings.area', { value: fmt.number(r.areaSqm, areaDigits(r.areaSqm)) }) : undefined,
    comparable.rentPerSqm ? t('assistant.rent.perSqm', { value: fmt.money(comparable.rentPerSqm.toFixed(2), r.currency) }) : undefined,
    r.furnished === undefined ? undefined : r.furnished ? t('assistant.rent.furnished') : t('assistant.rent.unfurnished'),
    r.roomDescription,
  ].filter(Boolean);
  const dates = [
    r.listedOn ? t('assistant.rent.listed', { date: fmt.date(r.listedOn) }) : undefined,
    t('assistant.rent.retrieved', { date: fmt.date(r.retrievedAt) }),
  ].filter(Boolean);
  return (
    <View style={{ paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border, gap: 2 }} testID={`comparable-${r.externalId}`}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm }}>
        <Text variant="figureS">{t('assistant.rent.perMonth', { value: fmt.money(r.monthlyRent, r.currency, { wholeUnits: true }) })}</Text>
        <Text variant="caption" color="textTertiary" numberOfLines={1} style={{ flexShrink: 1 }}>
          {r.source.name}
        </Text>
      </View>
      <Text variant="footnote" color="textSecondary">
        {facts.join(' · ')}
      </Text>
      <Text variant="caption" color="textTertiary">
        {dates.join(' · ')}
      </Text>
      {url ? (
        <Button
          label={t('assistant.rent.open')}
          icon="external"
          variant="ghost"
          size="sm"
          onPress={() => void WebBrowser.openBrowserAsync(url)}
          style={{ alignSelf: 'flex-start' }}
        />
      ) : (
        <Text variant="caption" color="textTertiary">
          {t('assistant.rent.noLink')}
        </Text>
      )}
    </View>
  );
}

function YieldsPanel({ listing, evidence }: { readonly listing: Listing; readonly evidence: RentEvidence }) {
  const { t } = useTranslation();
  const fmt = useFormat();
  const { colors, spacing } = useTheme();
  const a = useAssistantStore((s) => s.assumptions[listing.id]) ?? {};
  const setAssumption = useAssistantStore((s) => s.setAssumption);
  const currency = listing.currency;
  const money = (v: { toString(): string }) => (currency ? fmt.money(v.toString(), currency, { wholeUnits: true }) : v.toString());

  const estimated = evidence.kind === 'estimate' ? evidence.monthlyRent.toString() : undefined;
  const rent = a.monthlyRent ?? estimated;
  const vacancyRate = a.vacancyRate ?? DEFAULT_VACANCY;
  const y = rent ? listingYields(listing, { monthlyRent: rent, vacancyRate, annualCosts: a.annualCosts, purchaseCostRate: a.purchaseCostRate }) : undefined;

  return (
    <View style={{ marginTop: spacing.lg, paddingTop: spacing.md, borderTopWidth: 1, borderTopColor: colors.borderStrong, gap: spacing.sm }} testID="yields">
      <Text variant="overline" color="textSecondary">
        {t('assistant.yields.title')}
      </Text>
      <NumberField
        label={t('assistant.rent.yourRent')}
        hint={t('assistant.rent.yourRentHint')}
        value={a.monthlyRent}
        onChange={(monthlyRent) => setAssumption(listing.id, { monthlyRent })}
        suffix={currency}
        testID="yields-rent"
      />
      {y && rent ? (
        <View style={{ gap: spacing.xs }}>
          <Text variant="footnote" color="textSecondary" testID="yields-rent-used">
            {t('assistant.yields.rentUsed', {
              value: money(rent),
              source: a.monthlyRent ? t('assistant.yields.sourceUser') : t('assistant.yields.sourceEstimate'),
            })}
          </Text>
          <KeyValue
            label={t('assistant.yields.gross')}
            value={y.grossYield.ok ? fmt.percent(y.grossYield.value) : t('common.notAvailable')}
            emphasis
          />
          <Text variant="caption" color="textTertiary">
            {t('assistant.yields.grossFormula', { rent: money(y.annualRent), price: money(listing.price ?? '') })}
          </Text>
          {y.netYield ? (
            <>
              <KeyValue label={t('assistant.yields.net')} value={y.netYield.ok ? fmt.percent(y.netYield.value) : t('common.notAvailable')} emphasis />
              <Text variant="caption" color="textTertiary" testID="yields-net-formula">
                {t('assistant.yields.netFormula', {
                  rent: money(y.annualRent),
                  vacancy: money(y.vacancyLoss),
                  costs: money(y.runningCosts),
                  total: money(y.totalCost),
                })}
              </Text>
            </>
          ) : (
            <Text variant="footnote" color="textSecondary" testID="yields-need-costs">
              {t('assistant.yields.needCosts')}
            </Text>
          )}
          {!a.purchaseCostRate ? (
            <Text variant="caption" color="textTertiary">
              {t('assistant.yields.noPurchaseCosts')}
            </Text>
          ) : null}
        </View>
      ) : null}
      <NumberField
        label={t('assistant.yields.vacancy')}
        hint={t('assistant.yields.vacancyHint')}
        mode="percent"
        value={vacancyRate}
        onChange={(v) => setAssumption(listing.id, { vacancyRate: v ?? DEFAULT_VACANCY })}
        testID="yields-vacancy"
      />
      <NumberField
        label={t('assistant.yields.costs')}
        hint={t('assistant.yields.costsHint')}
        value={a.annualCosts}
        onChange={(annualCosts) => setAssumption(listing.id, { annualCosts })}
        suffix={currency}
        testID="yields-costs"
      />
      <NumberField
        label={t('assistant.yields.purchase')}
        hint={t('assistant.yields.purchaseHint')}
        mode="percent"
        value={a.purchaseCostRate}
        onChange={(purchaseCostRate) => setAssumption(listing.id, { purchaseCostRate })}
        testID="yields-purchase"
      />
      <Button
        label={t('assistant.yields.analyze')}
        icon="analyze"
        variant="secondary"
        onPress={() => router.push(analysisHref(listing, a, evidence))}
        testID="yields-analyze"
      />
    </View>
  );
}
