/**
 * Starts an analysis from a listing found in the app. The listing's price,
 * currency, location and size are filled in and shown as source data; the
 * user is asked only for what a listing does not say: the expected rent and,
 * optionally, running costs and purchase costs. Those are tagged as the
 * user's estimates. The full analysis form stays one tap away.
 *
 * Params: id (the listing id). From the search assistant, optionally also
 * rent (monthly), costs (annual), purchase and vacancy (fractions) and
 * rentFrom ("estimate" when the rent is the median of comparable asking
 * rents, "user" when it is the user's own figure). All stay editable.
 */
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { KeyValue } from '@/components/common/KeyValue';
import { NotFoundView } from '@/components/common/StateViews';
import { Badge, Button, Card, Icon, NumberField, ProvenanceBadge, Screen, Section, Skeleton, Text } from '@/components/ui';
import { countryName } from '@/domain/reference';
import { areaDigits } from '@/features/listings/area';
import { useAnalysisDraft, validateDraft, withUserFxRate } from '@/features/analysis/draft';
import { useListing } from '@/features/listings/providers';
import { draftFromListing, withEstimates } from '@/features/listings/toDraft';
import type { Listing } from '@/features/listings/types';
import { askingPriceText } from '@/features/listings/priceText';
import { useFormat } from '@/hooks/useFormat';
import { useLocale } from '@/hooks/useLocale';
import { useTranslation } from '@/i18n';
import { validationMessage } from '@/i18n/messages';
import { track } from '@/lib/analytics';
import { useSettings } from '@/stores/settings';
import { useTheme } from '@/theme/ThemeProvider';

export default function AnalyzeFromListingScreen() {
  const params = useLocalSearchParams<Readonly<Record<'id' | Prefill, string | undefined>>>();
  const listing = useListing(params.id);
  if (listing.isLoading) return <Skeleton height={240} />;
  if (!listing.data) return <NotFoundView />;
  return <FromListingForm listing={listing.data} prefill={readPrefill(params)} />;
}

type Prefill = 'rent' | 'costs' | 'purchase' | 'vacancy' | 'rentFrom';

interface PrefillValues {
  readonly rent?: string;
  readonly costs?: string;
  readonly purchase?: string;
  readonly vacancy?: string;
  readonly rentFrom?: 'estimate' | 'user';
}

const DECIMAL = /^\d{1,12}(\.\d{1,6})?$/;

/** Only plain non-negative decimals are taken from a link; anything else is ignored. */
function readPrefill(p: Readonly<Record<Prefill, string | undefined>>): PrefillValues {
  const num = (v: string | undefined) => (v && DECIMAL.test(v) ? v : undefined);
  const fraction = (v: string | undefined) => (num(v) && Number(v) < 1 ? v : undefined);
  return {
    rent: num(p.rent),
    costs: num(p.costs),
    purchase: fraction(p.purchase),
    vacancy: fraction(p.vacancy),
    rentFrom: p.rentFrom === 'estimate' || p.rentFrom === 'user' ? p.rentFrom : undefined,
  };
}

function FromListingForm({ listing, prefill }: { readonly listing: Listing; readonly prefill: PrefillValues }) {
  const { t } = useTranslation();
  const fmt = useFormat();
  const locale = useLocale();
  const { colors, spacing } = useTheme();
  const reportingCurrency = useSettings((s) => s.reportingCurrency);
  const fxRates = useSettings((s) => s.fxRates);
  const setDraft = useAnalysisDraft((s) => s.setDraft);
  const [monthlyRent, setMonthlyRent] = useState<string | undefined>(prefill.rent);
  const [annualExpenses, setAnnualExpenses] = useState<string | undefined>(prefill.costs);
  const [purchaseCostRate, setPurchaseCostRate] = useState<string | undefined>(prefill.purchase);
  const [errors, setErrors] = useState<Readonly<Record<string, string>>>({});

  const currency = listing.currency;
  const draft = () => {
    const d = withEstimates(withUserFxRate(draftFromListing(listing, reportingCurrency), fxRates), {
      monthlyRent,
      annualExpenses,
      purchaseCostRate,
    });
    // A vacancy the user set in the assistant replaces the default assumption and stays tagged as one.
    return prefill.vacancy ? { ...d, vacancyRate: prefill.vacancy } : d;
  };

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
          <KeyValue label={t('listings.askingPrice')} value={askingPriceText(listing, fmt, t)} />
          <KeyValue label={t('listings.location')} value={location} />
          {listing.areaSqm ? (
            <KeyValue label={t('analyzer.area')} value={t('listings.area', { value: fmt.number(listing.areaSqm, areaDigits(listing.areaSqm)) })} />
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
        {prefill.rentFrom && monthlyRent === prefill.rent ? (
          <Text variant="caption" color="textSecondary" testID="from-listing-rent-origin">
            {prefill.rentFrom === 'estimate' ? t('listings.rentFromEstimate') : t('listings.rentFromAssumption')}
          </Text>
        ) : null}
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
