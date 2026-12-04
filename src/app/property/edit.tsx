/**
 * Add or edit an owned property. When adding, an optional current value is
 * stored as the first entry of the append-only valuation history.
 *
 * Params: id (edit), next=detail (open the property after saving).
 */
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, View } from 'react-native';

import { Collapsible } from '@/components/common/Collapsible';
import { NotFoundView } from '@/components/common/StateViews';
import { DateField } from '@/components/forms/DateField';
import { SwitchRow } from '@/components/forms/SwitchRow';
import { Button, EmptyState, NumberField, Screen, Section, SelectField, Skeleton, TextField } from '@/components/ui';
import { todayIso } from '@/data/ids';
import { useAddValuation, useProperties, useProperty, useSaveProperty } from '@/data/hooks';
import { PROPERTY_TYPES, type OccupancyStatus } from '@/domain/types';
import {
  emptyPropertyForm,
  propertyFormFrom,
  validatePropertyForm,
  withCountry,
  type PropertyForm,
  type PropertyFormErrors,
} from '@/features/property/form';
import { isSampleId, SampleReadOnlyError } from '@/features/sample/sampleData';
import { openPaywall, usePlan } from '@/features/subscription/usePlan';
import { useCountryOptions, useCurrencyOptions } from '@/hooks/useReferenceOptions';
import { useTranslation } from '@/i18n';
import { validationMessage } from '@/i18n/messages';
import { track } from '@/lib/analytics';
import type { PriceKind, ValuationKind } from '@/lib/finance';
import { reportError } from '@/lib/monitoring';
import { useSettings } from '@/stores/settings';
import { useTheme } from '@/theme/ThemeProvider';

const OCCUPANCY: readonly OccupancyStatus[] = ['let', 'vacant', 'owner_occupied', 'under_renovation'];
const PRICE_KINDS: readonly PriceKind[] = ['transaction', 'agreed', 'offer', 'asking'];
const VALUATION_KINDS: readonly ValuationKind[] = ['appraisal', 'comparable_sales', 'owner_estimate', 'automated_estimate'];

export default function PropertyEditScreen() {
  const params = useLocalSearchParams<{ id?: string; next?: string }>();
  const { t } = useTranslation();
  const reportingCurrency = useSettings((s) => s.reportingCurrency);
  const existing = useProperty(params.id);
  const openDetail = params.next === 'detail';

  if (isSampleId(params.id)) {
    return (
      <Screen underHeader>
        <EmptyState icon="lock" title={t('common.sample')} body={t('common.sampleReadOnly')} />
      </Screen>
    );
  }
  if (params.id) {
    if (existing.isLoading) return <Skeleton height={200} />;
    if (!existing.data) return <NotFoundView />;
    return (
      <>
        <Stack.Screen options={{ title: t('property.editTitle') }} />
        <PropertyEditor key={existing.data.id} initial={propertyFormFrom(existing.data)} openDetailAfterSave={openDetail} />
      </>
    );
  }
  return (
    <>
      <Stack.Screen options={{ title: t('property.newTitle') }} />
      <PropertyEditor initial={emptyPropertyForm(reportingCurrency)} openDetailAfterSave={openDetail} />
    </>
  );
}

function PropertyEditor({ initial, openDetailAfterSave }: { readonly initial: PropertyForm; readonly openDetailAfterSave: boolean }) {
  const [form, setForm] = useState(initial);
  return <PropertyFormView form={form} onChange={setForm} openDetailAfterSave={openDetailAfterSave} />;
}

function PropertyFormView({
  form,
  onChange,
  openDetailAfterSave,
}: {
  readonly form: PropertyForm;
  readonly onChange: (f: PropertyForm) => void;
  readonly openDetailAfterSave: boolean;
}) {
  const { t } = useTranslation();
  const { spacing } = useTheme();
  const { isPro, limits } = usePlan();
  const countryOptions = useCountryOptions();
  const currencyOptions = useCurrencyOptions();
  const properties = useProperties();
  const save = useSaveProperty();
  const addValuation = useAddValuation();
  const [errors, setErrors] = useState<PropertyFormErrors>({});
  const [busy, setBusy] = useState(false);

  const f = form;
  const c = f.currency;
  const set = (patch: Partial<PropertyForm>) => onChange({ ...f, ...patch });
  const setMortgage = (patch: Partial<PropertyForm['mortgage']>) => set({ mortgage: { ...f.mortgage, ...patch } });
  const err = (key: string) => validationMessage(t, errors[key]);
  const creating = !f.id;

  const submit = async () => {
    if (creating) {
      const own = (properties.data ?? []).filter((p) => !p.isDemo).length;
      if (!isPro && own >= limits.portfolioProperties) {
        openPaywall('unlimited_properties');
        return;
      }
    }
    const result = validatePropertyForm(f, new Date().getFullYear());
    if (!result.valid) {
      setErrors(result.errors);
      Alert.alert(t('validation.fixErrors'));
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      const saved = await save.mutateAsync(result.record);
      if (result.initialValuation) {
        await addValuation.mutateAsync({
          propertyId: saved.id,
          value: result.initialValuation,
          currency: saved.currency,
          kind: f.valuationKind,
          valuedOn: todayIso(),
        });
      }
      if (creating) {
        track('property_added', { source: 'form', mortgage: f.hasMortgage });
        router.replace({ pathname: '/property/[id]', params: { id: saved.id } });
      } else if (openDetailAfterSave) {
        router.replace({ pathname: '/property/[id]', params: { id: saved.id } });
      } else {
        router.back();
      }
    } catch (e) {
      if (e instanceof SampleReadOnlyError) Alert.alert(t('common.sampleReadOnly'));
      else {
        reportError(e);
        Alert.alert(t('common.errorTitle'), t('common.errorBody'));
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen
      underHeader
      footer={<Button label={t('common.save')} onPress={() => void submit()} loading={busy} fullWidth testID="property-save" />}
      testID="property-edit"
    >
      <Section title={t('property.details')}>
        <TextField label={t('property.fields.name')} value={f.name} onChangeText={(name) => set({ name })} error={err('name')} testID="property-name" />
        <SelectField
          label={t('property.fields.type')}
          value={f.type}
          searchable={false}
          options={PROPERTY_TYPES.map((p) => ({ value: p, label: t(`propertyType.${p}`) }))}
          onChange={(v) => set({ type: v as PropertyForm['type'] })}
        />
        <SelectField
          label={t('property.fields.country')}
          value={f.country}
          options={countryOptions}
          onChange={(v) => onChange(withCountry(f, v))}
          error={err('country')}
          testID="property-country"
        />
        <TextField label={t('property.fields.city')} value={f.city} onChangeText={(city) => set({ city })} />
        <TextField label={t('property.fields.neighborhood')} value={f.neighborhood} onChangeText={(neighborhood) => set({ neighborhood })} />
        <TextField label={t('property.fields.address')} value={f.address} onChangeText={(address) => set({ address })} />
        <SelectField
          label={t('property.fields.occupancy')}
          value={f.occupancy}
          searchable={false}
          options={OCCUPANCY.map((o) => ({ value: o, label: t(`occupancy.${o}`) }))}
          onChange={(v) => set({ occupancy: v as OccupancyStatus })}
        />
      </Section>

      <Section title={t('property.figures')}>
        <SelectField label={t('property.fields.currency')} value={c} options={currencyOptions} onChange={(currency) => set({ currency })} error={err('currency')} />
        <NumberField
          label={t('property.fields.purchasePrice')}
          value={f.purchasePrice}
          onChange={(purchasePrice) => set({ purchasePrice })}
          suffix={c}
          error={err('purchasePrice')}
          testID="property-price"
        />
        <SelectField
          label={t('priceKind.label')}
          value={f.purchasePriceKind}
          searchable={false}
          options={PRICE_KINDS.map((k) => ({ value: k, label: t(`priceKind.${k}`) }))}
          onChange={(v) => set({ purchasePriceKind: v as PriceKind })}
        />
        <DateField
          label={t('property.fields.purchaseDate')}
          value={f.purchaseDate}
          onChange={(purchaseDate) => set({ purchaseDate })}
          error={err('purchaseDate')}
        />
        <NumberField
          label={t('property.fields.acquisitionCosts')}
          value={f.acquisitionCosts}
          onChange={(acquisitionCosts) => set({ acquisitionCosts })}
          suffix={c}
          error={err('acquisitionCosts')}
        />
        <NumberField
          label={t('property.fields.ownershipShare')}
          mode="percent"
          value={f.ownershipShare}
          onChange={(ownershipShare) => set({ ownershipShare })}
          error={err('ownershipShare')}
        />
        {f.id ? null : (
          <>
            <NumberField
              label={t('property.fields.currentValue')}
              hint={t('property.fields.currentValueHint')}
              value={f.currentValue}
              onChange={(currentValue) => set({ currentValue })}
              suffix={c}
              error={err('currentValue')}
              testID="property-current-value"
            />
            {f.currentValue ? (
              <SelectField
                label={t('property.fields.valuationKind')}
                value={f.valuationKind}
                searchable={false}
                options={VALUATION_KINDS.map((k) => ({ value: k, label: t(`valuationKind.${k}`) }))}
                onChange={(v) => set({ valuationKind: v as ValuationKind })}
              />
            ) : null}
          </>
        )}
      </Section>

      <Section title={t('property.rental')}>
        <NumberField
          label={t('property.fields.monthlyRent')}
          value={f.monthlyRent}
          onChange={(monthlyRent) => set({ monthlyRent })}
          suffix={c}
          error={err('monthlyRent')}
          testID="property-rent"
        />
        <NumberField
          label={t('property.fields.monthlyExpenses')}
          hint={t('property.fields.monthlyExpensesHint')}
          value={f.monthlyOperatingExpenses}
          onChange={(monthlyOperatingExpenses) => set({ monthlyOperatingExpenses })}
          suffix={c}
          error={err('monthlyOperatingExpenses')}
        />
        {f.occupancy === 'let' ? (
          <NumberField
            label={t('property.fields.rentDueDay')}
            mode="integer"
            value={f.rentDueDay}
            onChange={(rentDueDay) => set({ rentDueDay })}
            error={err('rentDueDay')}
          />
        ) : null}
      </Section>

      <Section title={t('property.mortgage')}>
        <SwitchRow
          label={t('property.fields.hasMortgage')}
          value={f.hasMortgage}
          onChange={(hasMortgage) => set({ hasMortgage })}
          testID="property-has-mortgage"
        />
        {f.hasMortgage ? (
          <>
            <TextField label={t('property.fields.lender')} value={f.mortgage.lender} onChangeText={(lender) => setMortgage({ lender })} />
            <NumberField
              label={t('property.fields.principal')}
              value={f.mortgage.principal}
              onChange={(principal) => setMortgage({ principal })}
              suffix={c}
              error={err('mortgage.principal')}
            />
            <View style={{ flexDirection: 'row', gap: spacing.md }}>
              <View style={{ flex: 1 }}>
                <NumberField
                  label={t('property.fields.rate')}
                  mode="percent"
                  value={f.mortgage.rate}
                  onChange={(rate) => setMortgage({ rate })}
                  error={err('mortgage.rate')}
                />
              </View>
              <View style={{ flex: 1 }}>
                <NumberField
                  label={t('property.fields.term')}
                  mode="integer"
                  value={f.mortgage.termYears}
                  onChange={(termYears) => setMortgage({ termYears })}
                  error={err('mortgage.termYears')}
                />
              </View>
            </View>
            <DateField
              label={t('property.fields.startDate')}
              value={f.mortgage.startDate}
              onChange={(startDate) => setMortgage({ startDate })}
              error={err('mortgage.startDate')}
            />
            <NumberField
              label={t('property.fields.interestOnly')}
              mode="integer"
              value={f.mortgage.interestOnlyYears}
              onChange={(interestOnlyYears) => setMortgage({ interestOnlyYears })}
              error={err('mortgage.interestOnlyYears')}
            />
            <SelectField
              label={t('property.fields.rateType')}
              value={f.mortgage.rateType}
              searchable={false}
              options={[
                { value: 'fixed', label: t('analyzer.fixedRate') },
                { value: 'variable', label: t('analyzer.variableRate') },
              ]}
              onChange={(v) => setMortgage({ rateType: v as 'fixed' | 'variable' })}
            />
          </>
        ) : null}
      </Section>

      <Collapsible title={t('common.optional')} subtitle={`${t('property.fields.area')} · ${t('property.fields.rooms')} · ${t('property.fields.notes')}`}>
        <NumberField label={t('property.fields.area')} value={f.areaSqm} onChange={(areaSqm) => set({ areaSqm })} error={err('areaSqm')} />
        <View style={{ flexDirection: 'row', gap: spacing.md }}>
          <View style={{ flex: 1 }}>
            <NumberField label={t('property.fields.rooms')} mode="integer" value={f.rooms} onChange={(rooms) => set({ rooms })} error={err('rooms')} />
          </View>
          <View style={{ flex: 1 }}>
            <NumberField
              label={t('property.fields.buildingYear')}
              mode="integer"
              value={f.buildingYear}
              onChange={(buildingYear) => set({ buildingYear })}
              error={err('buildingYear')}
            />
          </View>
        </View>
        <TextField label={t('property.fields.agentContact')} value={f.agentContact} onChangeText={(agentContact) => set({ agentContact })} />
        <TextField label={t('property.fields.notes')} value={f.notes} onChangeText={(notes) => set({ notes })} multiline />
      </Collapsible>
    </Screen>
  );
}
