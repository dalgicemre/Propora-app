/**
 * Starts an analysis from a listing found in the app. The listing's price,
 * currency, location and size are filled in and shown as source data; the
 * user is asked only for what a listing does not say: the expected rent and,
 * optionally, running costs and purchase costs. Those are tagged as the
 * user's estimates. The full analysis form stays one tap away.
 *
 * Params: id (the listing id).
 */
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { KeyValue } from '@/components/common/KeyValue';
import { NotFoundView } from '@/components/common/StateViews';
import { Badge, Button, Card, Icon, NumberField, ProvenanceBadge, Screen, Section, Skeleton, Text } from '@/components/ui';
import { countryName } from '@/domain/reference';
import { useAnalysisDraft, validateDraft, withUserFxRate } from '@/features/analysis/draft';
import { useListing } from '@/features/listings/providers';
import { draftFromListing, withEstimates } from '@/features/listings/toDraft';
import type { Listing } from '@/features/listings/types';
import { useFormat } from '@/hooks/useFormat';
import { useLocale } from '@/hooks/useLocale';
import { useTranslation } from '@/i18n';
import { validationMessage } from '@/i18n/messages';
import { track } from '@/lib/analytics';
import { useSettings } from '@/stores/settings';
import { useTheme } from '@/theme/ThemeProvider';

export default function AnalyzeFromListingScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const listing = useListing(id);
  if (listing.isLoading) return <Skeleton height={240} />;
  if (!listing.data) return <NotFoundView />;
  return <FromListingForm listing={listing.data} />;
}

function FromListingForm({ listing }: { readonly listing: Listing }) {
  const { t } = useTranslation();
  const fmt = useFormat();
  const locale = useLocale();
  const { colors, spacing } = useTheme();
  const reportingCurrency = useSettings((s) => s.reportingCurrency);
  const fxRates = useSettings((s) => s.fxRates);
  const setDraft = useAnalysisDraft((s) => s.setDraft);
  const [monthlyRent, setMonthlyRent] = useState<string | undefined>();
  const [annualExpenses, setAnnualExpenses] = useState<string | undefined>();
  const [purchaseCostRate, setPurchaseCostRate] = useState<string | undefined>();
  const [errors, setErrors] = useState<Readonly<Record<string, string>>>({});

  const currency = listing.currency;
  const draft = () =>
    withEstimates(withUserFxRate(draftFromListing(listing, reportingCurrency), fxRates), {
      monthlyRent,
      annualExpenses,
      purchaseCostRate,
    });

  const calculate = () => {
    const d = draft();
    const result = validateDraft(d);
    if (!result.valid) {
      setErrors(result.errors);
      return;
    }
    setErrors({});
    track('analysis_calculated', {
      leveraged: false,
      cross_currency: d.currency !== d.reportingCurrency,
      from_listing: true,
    });
    setDraft(d);
    router.push('/analysis/preview');
  };

  const openFullForm = () => {
    setDraft(draft());
    router.push({ pathname: '/analysis/edit', params: { draft: '1' } });
  };

  const location = [listing.neighborhood, listing.city, countryName(listing.country, locale)].filter(Boolean).join(', ');
  const demo = listing.source.kind === 'demo';

  return (
    <Screen
      underHeader
      testID="from-listing-screen"
      footer={
        <Button label={t('listings.calculate')} icon="analyze" size="lg" fullWidth onPress={calculate} testID="from-listing-calculate" />
      }
    >
      <Text variant="title2" style={{ marginBottom: spacing.xl }}>
        {t('listings.fromListingSubtitle')}
      </Text>

      <Section title={t('listings.sourceData')} caption={t('listings.sourceDataBody')}>
        <Card testID="from-listing-source">
          <View
            style={{
              flexDirection: 'row',
              flexWrap: 'wrap',
              gap: spacing.xs,
              marginBottom: spacing.sm,
            }}
          >
            <ProvenanceBadge provenance="listing" />
            {demo ? <Badge label={t('listings.demoBadge')} tone="warning" /> : null}
          </View>
          <Text variant="headline">{listing.title}</Text>
          <KeyValue label={t('listings.askingPrice')} value={fmt.money(listing.price, currency, { wholeUnits: true })} />
          <KeyValue label={t('listings.location')} value={location} />
          {listing.areaSqm ? (
            <KeyValue label={t('analyzer.area')} value={t('listings.area', { value: fmt.number(listing.areaSqm) })} />
          ) : null}
          {listing.rooms !== undefined ? (
            <KeyValue
              label={t('listings.rooms')}
              value={listing.country === 'BG' ? t('listings.roomsValue', { count: listing.rooms }) : String(listing.rooms)}
            />
          ) : null}
          <Text variant="caption" color="textTertiary" style={{ marginTop: spacing.xs }}>
            {t('listings.source', { name: listing.source.name })}
          </Text>
        </Card>
      </Section>

      <Section title={t('listings.yourEstimates')} caption={t('listings.yourEstimatesBody')}>
        <ProvenanceBadge provenance="estimate" />
        <NumberField
          label={t('listings.monthlyRent')}
          hint={t('listings.monthlyRentHint')}
          value={monthlyRent}
          onChange={setMonthlyRent}
          suffix={currency}
          error={validationMessage(t, errors.monthlyRent)}
          testID="from-listing-rent"
        />
        <NumberField
          label={t('listings.annualExpenses')}
          hint={t('listings.annualExpensesHint')}
          value={annualExpenses}
          onChange={setAnnualExpenses}
          suffix={currency}
          error={validationMessage(t, errors['operatingExpenses.otherOperatingExpenses'])}
          testID="from-listing-expenses"
        />
        <NumberField
          label={t('listings.purchaseCosts')}
          hint={t('listings.purchaseCostsHint')}
          mode="percent"
          value={purchaseCostRate}
          onChange={setPurchaseCostRate}
          suffix="%"
          error={validationMessage(t, errors['acquisition.otherAcquisitionCosts'])}
          testID="from-listing-purchase-costs"
        />
      </Section>

      <View
        style={{
          flexDirection: 'row',
          gap: spacing.sm,
          alignItems: 'flex-start',
        }}
      >
        <Icon name="info" size={16} color={colors.textTertiary} />
        <Text variant="footnote" color="textSecondary" style={{ flex: 1 }}>
          {t('listings.assumptionsNote')}
        </Text>
      </View>
      <Button label={t('listings.fullForm')} variant="ghost" icon="tune" onPress={openFullForm} testID="from-listing-full-form" />
    </Screen>
  );
}
