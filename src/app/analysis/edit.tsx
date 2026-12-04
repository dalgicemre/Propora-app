/**
 * Analyzer form. Basic inputs first; costs, financing and assumptions are
 * one tap away (progressive disclosure). Every key figure can be tagged as
 * confirmed, estimate or assumption, and the price as asking, offer, agreed
 * or transaction price. Validation uses the engine's own schema.
 *
 * Params: id (edit a saved analysis), country (prefill), draft=1 (continue
 * the in-memory draft, e.g. from the quick calculator or the preview screen).
 */
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, View } from 'react-native';

import { Collapsible } from '@/components/common/Collapsible';
import { NotFoundView } from '@/components/common/StateViews';
import { CostField } from '@/components/forms/CostField';
import { ProvenancePicker } from '@/components/forms/ProvenancePicker';
import { SwitchRow } from '@/components/forms/SwitchRow';
import { Button, ChipGroup, NumberField, Screen, Section, SelectField, Skeleton, Text, TextField } from '@/components/ui';
import { useAnalysis, useCostTemplates, useSaveAnalysis, useSaveCostTemplate } from '@/data/hooks';
import { defaultCurrencyForCountry } from '@/domain/reference';
import { OPPORTUNITY_STATUSES, PROPERTY_TYPES } from '@/domain/types';
import {
  ACQUISITION_KEYS,
  draftCosts,
  draftFromAnalysis,
  draftToRecord,
  newDraft,
  OPERATING_KEYS,
  useAnalysisDraft,
  validateDraft,
  withUserFxRate,
  type AnalysisDraft,
  type CostDraft,
} from '@/features/analysis/draft';
import { isSampleId } from '@/features/sample/sampleData';
import { useCountryOptions, useCurrencyOptions } from '@/hooks/useReferenceOptions';
import { useTranslation } from '@/i18n';
import { validationMessage } from '@/i18n/messages';
import { track } from '@/lib/analytics';
import { type CostInput, type PriceKind, type Provenance, type QualityField } from '@/lib/finance';
import { useSettings } from '@/stores/settings';
import { useTheme } from '@/theme/ThemeProvider';

const PRICE_KINDS: readonly PriceKind[] = ['asking', 'offer', 'agreed', 'transaction'];

export default function AnalysisEditScreen() {
  const params = useLocalSearchParams<{ id?: string; country?: string; draft?: string }>();
  const reportingCurrency = useSettings((s) => s.reportingCurrency);
  const memoryDraft = useAnalysisDraft((s) => s.draft);
  const fromMemory = params.draft === '1' ? memoryDraft : null;
  const saved = useAnalysis(fromMemory ? undefined : params.id);

  if (fromMemory) return <AnalysisEditor initial={fromMemory} />;
  if (params.id) {
    if (saved.isLoading) return <Skeleton height={200} />;
    if (!saved.data) return <NotFoundView />;
    return <AnalysisEditor key={saved.data.id} initial={draftFromAnalysis(saved.data, reportingCurrency)} />;
  }
  const currency = defaultCurrencyForCountry(params.country) ?? reportingCurrency;
  return <AnalysisEditor initial={newDraft({ currency, reportingCurrency, country: params.country })} />;
}

function AnalysisEditor({ initial }: { readonly initial: AnalysisDraft }) {
  const fxRates = useSettings((s) => s.fxRates);
  // The user's own exchange rate is offered whenever the property currency differs.
  const [draft, setDraft] = useState(() => withUserFxRate(initial, fxRates));
  return (
    <AnalysisForm
      draft={draft}
      onChange={(d) => setDraft(withUserFxRate(d, fxRates))}
      editingSaved={!!draft.id && !isSampleId(draft.id)}
    />
  );
}

function AnalysisForm({
  draft,
  onChange,
  editingSaved,
}: {
  readonly draft: AnalysisDraft;
  readonly onChange: (d: AnalysisDraft) => void;
  readonly editingSaved: boolean;
}) {
  const { t } = useTranslation();
  const { spacing } = useTheme();
  const countryOptions = useCountryOptions();
  const currencyOptions = useCurrencyOptions();
  const templates = useCostTemplates();
  const saveTemplate = useSaveCostTemplate();
  const saveAnalysis = useSaveAnalysis();
  const setMemoryDraft = useAnalysisDraft((s) => s.setDraft);
  const [errors, setErrors] = useState<Readonly<Record<string, string>>>({});
  const [templateName, setTemplateName] = useState('');

  const d = draft;
  const c = d.currency;
  const set = (patch: Partial<AnalysisDraft>) => onChange({ ...d, ...patch });
  const setProv = (field: QualityField, p: Provenance) => set({ provenance: { ...d.provenance, [field]: p } });
  const err = (path: string) => validationMessage(t, errors[path]);
  const cross = d.currency !== d.reportingCurrency;

  const acquisitionTotal = useMemo(() => ACQUISITION_KEYS.filter((k) => d.acquisition[k].value).length, [d.acquisition]);
  const operatingTotal = useMemo(() => OPERATING_KEYS.filter((k) => d.operating[k].value).length, [d.operating]);

  const submit = async () => {
    const result = validateDraft(d);
    if (!result.valid) {
      setErrors(result.errors);
      Alert.alert(t('validation.fixErrors'));
      return;
    }
    setErrors({});
    track('analysis_calculated', { leveraged: d.useLoan, cross_currency: cross });
    if (editingSaved) {
      const savedRecord = await saveAnalysis.mutateAsync(draftToRecord(d, result.inputs, t('analyzer.newTitle')));
      router.replace({ pathname: '/analysis/[id]', params: { id: savedRecord.id } });
      return;
    }
    setMemoryDraft(d);
    router.push('/analysis/preview');
  };

  const applyTemplate = (id: string) => {
    const tpl = templates.data?.find((x) => x.id === id);
    if (!tpl) return;
    const toDraft = (input: CostInput | undefined, fallback: CostDraft): CostDraft =>
      !input
        ? { ...fallback, value: undefined }
        : input.kind === 'fixed'
          ? { ...fallback, mode: 'fixed', value: String(input.amount) }
          : { mode: 'percent', value: String(input.rate), base: input.base };
    set({
      acquisition: Object.fromEntries(ACQUISITION_KEYS.map((k) => [k, toDraft(tpl.acquisition[k], d.acquisition[k])])) as AnalysisDraft['acquisition'],
      operating: Object.fromEntries(OPERATING_KEYS.map((k) => [k, toDraft(tpl.operatingExpenses[k], d.operating[k])])) as AnalysisDraft['operating'],
      vacancyRate: tpl.vacancyRate ?? d.vacancyRate,
    });
  };

  const storeTemplate = async () => {
    await saveTemplate.mutateAsync({
      name: templateName.trim() || `${d.country ?? ''} ${t('analyzer.sections.acquisition')}`.trim(),
      country: d.country,
      ...draftCosts(d),
      vacancyRate: d.vacancyRate,
    });
    setTemplateName('');
    Alert.alert(t('analyzer.templateSaved'));
  };

  const provenanceRow = (field: QualityField) => (
    <View style={{ gap: spacing.xs }}>
      <Text variant="caption" color="textTertiary">
        {t('provenance.label')}
      </Text>
      <ProvenancePicker value={d.provenance[field]} onChange={(p) => setProv(field, p)} />
    </View>
  );

  return (
    <Screen
      underHeader
      footer={
        <Button
          label={t('analyzer.calculate')}
          size="lg"
          fullWidth
          icon="analyze"
          loading={saveAnalysis.isPending}
          onPress={() => void submit()}
          testID="analyzer-calculate"
        />
      }
      testID="analyzer-screen"
    >
      <Stack.Screen options={{ title: d.id ? t('analyzer.editTitle') : t('analyzer.newTitle') }} />

      <Section title={t('analyzer.sections.property')}>
        <TextField
          label={t('analyzer.name')}
          value={d.name}
          placeholder={t('analyzer.namePlaceholder')}
          onChangeText={(name) => set({ name })}
          testID="analyzer-name"
        />
        <ChipGroup
          multiple={false}
          selected={[d.propertyType]}
          onChange={([propertyType]) => propertyType && set({ propertyType })}
          options={PROPERTY_TYPES.map((p) => ({ value: p, label: t(`propertyType.${p}`) }))}
        />
        <SelectField
          label={t('analyzer.country')}
          value={d.country}
          options={countryOptions}
          onChange={(country) => {
            const currency = defaultCurrencyForCountry(country);
            set({ country, ...(currency && !d.purchasePrice ? { currency, fxRate: undefined } : {}) });
          }}
          testID="analyzer-country"
        />
        <TextField label={t('analyzer.city')} value={d.city ?? ''} onChangeText={(city) => set({ city })} />
        <Collapsible title={t('analyzer.showMore')}>
          <TextField label={t('analyzer.neighborhood')} value={d.neighborhood ?? ''} onChangeText={(neighborhood) => set({ neighborhood })} />
          <TextField label={t('analyzer.address')} value={d.address ?? ''} onChangeText={(address) => set({ address })} />
          <TextField
            label={t('analyzer.listingUrl')}
            value={d.listingUrl ?? ''}
            onChangeText={(listingUrl) => set({ listingUrl })}
            keyboardType="url"
            autoCapitalize="none"
            autoCorrect={false}
          />
          <NumberField label={t('analyzer.area')} value={d.areaSqm} onChange={(areaSqm) => set({ areaSqm })} error={err('areaSqm')} />
          {provenanceRow('areaSqm')}
          <NumberField label={t('analyzer.rooms')} mode="integer" value={d.rooms} onChange={(rooms) => set({ rooms })} />
          <NumberField label={t('analyzer.buildingYear')} mode="integer" value={d.buildingYear} onChange={(buildingYear) => set({ buildingYear })} />
        </Collapsible>
      </Section>

      <Section title={t('analyzer.sections.price')}>
        <SelectField label={t('analyzer.currency')} value={d.currency} options={currencyOptions} onChange={(currency) => set({ currency, fxRate: undefined })} />
        <NumberField
          label={t('analyzer.purchasePrice')}
          value={d.purchasePrice}
          onChange={(purchasePrice) => set({ purchasePrice })}
          suffix={c}
          error={err('purchasePrice')}
          testID="analyzer-price"
        />
        <ChipGroup
          multiple={false}
          selected={[d.priceKind]}
          onChange={([priceKind]) => priceKind && set({ priceKind })}
          options={PRICE_KINDS.map((k) => ({ value: k, label: t(`priceKind.${k}`) }))}
        />
        {provenanceRow('purchasePrice')}
        <NumberField
          label={t('analyzer.marketValue')}
          hint={t('analyzer.marketValueHint')}
          value={d.currentMarketValue}
          onChange={(currentMarketValue) => set({ currentMarketValue })}
          suffix={c}
          error={err('currentMarketValue')}
        />
      </Section>

      <Section title={t('analyzer.sections.income')}>
        <NumberField
          label={t('analyzer.monthlyRent')}
          value={d.monthlyRent}
          onChange={(monthlyRent) => set({ monthlyRent })}
          suffix={c}
          error={err('monthlyRent')}
          testID="analyzer-rent"
        />
        {provenanceRow('monthlyRent')}
        <NumberField
          label={t('analyzer.vacancy')}
          hint={t('analyzer.vacancyHint')}
          mode="percent"
          value={d.vacancyRate}
          onChange={(vacancyRate) => set({ vacancyRate })}
          error={err('vacancyRate')}
        />
        {provenanceRow('vacancyRate')}
        <NumberField
          label={t('analyzer.otherIncome')}
          hint={t('analyzer.otherIncomeHint')}
          value={d.otherMonthlyIncome}
          onChange={(otherMonthlyIncome) => set({ otherMonthlyIncome })}
          suffix={c}
          error={err('otherMonthlyIncome')}
        />
      </Section>

      <Collapsible
        title={t('analyzer.sections.acquisition')}
        subtitle={acquisitionTotal ? `${acquisitionTotal} / ${ACQUISITION_KEYS.length}` : t('common.optional')}
        testID="analyzer-acquisition"
      >
        {templates.data?.length ? (
          <SelectField
            label={t('analyzer.applyTemplate')}
            value={undefined}
            options={templates.data.map((tpl) => ({ value: tpl.id, label: tpl.name }))}
            onChange={applyTemplate}
            searchable={false}
          />
        ) : (
          <Text variant="footnote" color="textTertiary">
            {t('analyzer.noTemplates')}
          </Text>
        )}
        {ACQUISITION_KEYS.map((k) => (
          <CostField
            key={k}
            label={t(`acquisitionCost.${k}`)}
            value={d.acquisition[k]}
            currency={c}
            error={err(`acquisition.${k}`)}
            onChange={(v) => set({ acquisition: { ...d.acquisition, [k]: v } })}
          />
        ))}
        {provenanceRow('acquisitionCosts')}
      </Collapsible>

      <Collapsible
        title={t('analyzer.sections.operating')}
        subtitle={operatingTotal ? `${operatingTotal} / ${OPERATING_KEYS.length}` : t('common.optional')}
        testID="analyzer-operating"
      >
        {OPERATING_KEYS.map((k) => (
          <CostField
            key={k}
            label={t(`operatingExpense.${k}`)}
            value={d.operating[k]}
            currency={c}
            period={t('analyzer.annual')}
            error={err(`operatingExpenses.${k}`)}
            onChange={(v) => set({ operating: { ...d.operating, [k]: v } })}
          />
        ))}
        <CostField
          label={t('analyzer.capexReserve')}
          hint={t('analyzer.capexReserveHint')}
          value={d.capexReserve}
          currency={c}
          period={t('analyzer.annual')}
          error={err('capexReserve')}
          onChange={(capexReserve) => set({ capexReserve })}
        />
        {provenanceRow('operatingExpenses')}
        <TextField label={t('analyzer.templateName')} value={templateName} onChangeText={setTemplateName} />
        <Button
          label={t('analyzer.saveTemplate')}
          variant="secondary"
          size="sm"
          icon="bookmark"
          loading={saveTemplate.isPending}
          onPress={() => void storeTemplate()}
          style={{ alignSelf: 'flex-start' }}
        />
      </Collapsible>

      <Collapsible title={t('analyzer.sections.financing')} subtitle={d.useLoan ? t('common.on') : t('common.off')} initiallyOpen={d.useLoan} testID="analyzer-financing">
        <SwitchRow label={t('analyzer.useLoan')} value={d.useLoan} onChange={(useLoan) => set({ useLoan })} testID="analyzer-use-loan" />
        {d.useLoan ? (
          <>
            <CostField
              label={t('analyzer.loanAmount')}
              value={d.loan.amount}
              currency={c}
              error={err('financing.loanAmount')}
              onChange={(amount) => set({ loan: { ...d.loan, amount } })}
            />
            <NumberField
              label={t('analyzer.interestRate')}
              mode="percent"
              value={d.loan.rate}
              onChange={(rate) => set({ loan: { ...d.loan, rate } })}
              error={err('financing.annualInterestRate')}
              testID="analyzer-rate"
            />
            <NumberField
              label={t('analyzer.term')}
              mode="integer"
              value={d.loan.termYears}
              onChange={(termYears) => set({ loan: { ...d.loan, termYears } })}
              error={err('financing.termYears')}
            />
            <NumberField
              label={t('analyzer.interestOnly')}
              mode="integer"
              value={d.loan.interestOnlyYears}
              onChange={(interestOnlyYears) => set({ loan: { ...d.loan, interestOnlyYears } })}
              error={err('financing.interestOnlyYears')}
            />
            <View style={{ gap: spacing.xs }}>
              <Text variant="subhead" color="textSecondary">
                {t('analyzer.rateType')}
              </Text>
              <ChipGroup
                multiple={false}
                selected={[d.loan.rateType]}
                onChange={([rateType]) => rateType && set({ loan: { ...d.loan, rateType } })}
                options={[
                  { value: 'fixed', label: t('analyzer.fixedRate') },
                  { value: 'variable', label: t('analyzer.variableRate') },
                ]}
              />
              <Text variant="caption" color="textTertiary">
                {t('analyzer.variableHint')}
              </Text>
            </View>
            <CostField
              label={t('analyzer.loanFees')}
              value={d.loan.fees}
              currency={c}
              error={err('financing.fees')}
              onChange={(fees) => set({ loan: { ...d.loan, fees } })}
            />
            {provenanceRow('financing')}
          </>
        ) : null}
      </Collapsible>

      <Collapsible title={t('analyzer.sections.assumptions')} subtitle={t('analyzer.assumptionsNote')}>
        <NumberField
          label={t('analyzer.rentGrowth')}
          mode="percent"
          value={d.assumptions.rentGrowthRate}
          onChange={(rentGrowthRate) => set({ assumptions: { ...d.assumptions, rentGrowthRate } })}
          error={err('assumptions.rentGrowthRate')}
        />
        <NumberField
          label={t('analyzer.expenseGrowth')}
          mode="percent"
          value={d.assumptions.expenseGrowthRate}
          onChange={(expenseGrowthRate) => set({ assumptions: { ...d.assumptions, expenseGrowthRate } })}
          error={err('assumptions.expenseGrowthRate')}
        />
        <NumberField
          label={t('analyzer.appreciation')}
          mode="percent"
          value={d.assumptions.appreciationRate}
          onChange={(appreciationRate) => set({ assumptions: { ...d.assumptions, appreciationRate } })}
          error={err('assumptions.appreciationRate')}
        />
        <NumberField
          label={t('analyzer.inflation')}
          mode="percent"
          value={d.assumptions.inflationRate}
          onChange={(inflationRate) => set({ assumptions: { ...d.assumptions, inflationRate } })}
          error={err('assumptions.inflationRate')}
        />
        <NumberField
          label={t('analyzer.discountRate')}
          hint={t('analyzer.discountRateHint')}
          mode="percent"
          value={d.assumptions.discountRate}
          onChange={(discountRate) => set({ assumptions: { ...d.assumptions, discountRate } })}
          error={err('assumptions.discountRate')}
        />
        <NumberField
          label={t('analyzer.holdingPeriod')}
          mode="integer"
          value={d.assumptions.holdingPeriodYears}
          onChange={(holdingPeriodYears) => set({ assumptions: { ...d.assumptions, holdingPeriodYears } })}
          error={err('assumptions.holdingPeriodYears')}
        />
        <CostField
          label={t('analyzer.sellingCosts')}
          value={d.assumptions.sellingCosts}
          currency={c}
          error={err('assumptions.sellingCosts')}
          onChange={(sellingCosts) => set({ assumptions: { ...d.assumptions, sellingCosts } })}
        />
      </Collapsible>

      {cross ? (
        <Collapsible title={t('analyzer.sections.currency')} subtitle={`${c} → ${d.reportingCurrency}`} initiallyOpen>
          <NumberField
            label={t('analyzer.fxRate', { reporting: d.reportingCurrency, currency: c })}
            hint={t('analyzer.fxRateHint')}
            value={d.fxRate}
            onChange={(fxRate) => set({ fxRate })}
            error={err('currencyContext.fxRate')}
          />
          <NumberField
            label={t('analyzer.fxChange')}
            hint={t('analyzer.fxChangeHint', { currency: c, reporting: d.reportingCurrency })}
            mode="percent"
            value={d.fxChange}
            onChange={(fxChange) => set({ fxChange })}
            error={err('currencyContext.annualFxChangeRate')}
          />
        </Collapsible>
      ) : null}

      <Collapsible title={t('analyzer.sections.notes')} subtitle={t(`opportunityStatus.${d.status}`)}>
        <ChipGroup
          multiple={false}
          selected={[d.status]}
          onChange={([status]) => status && set({ status })}
          options={OPPORTUNITY_STATUSES.map((s) => ({ value: s, label: t(`opportunityStatus.${s}`) }))}
        />
        <TextField
          label={t('analyzer.notes')}
          value={d.notes ?? ''}
          onChangeText={(notes) => set({ notes })}
          multiline
          numberOfLines={4}
          textAlignVertical="top"
        />
      </Collapsible>
    </Screen>
  );
}
