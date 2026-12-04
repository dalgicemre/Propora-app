/**
 * Record a market valuation. Valuations are appended to the history; an
 * earlier value is never overwritten.
 */
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert } from 'react-native';

import { NotFoundView } from '@/components/common/StateViews';
import { DateField, isIsoDate } from '@/components/forms/DateField';
import { Button, Card, NumberField, Screen, Section, SelectField, Text, TextField } from '@/components/ui';
import { todayIso } from '@/data/ids';
import { useAddValuation, useProperty } from '@/data/hooks';
import { useTranslation } from '@/i18n';
import { D, type ValuationKind } from '@/lib/finance';
import { reportError } from '@/lib/monitoring';

const KINDS: readonly ValuationKind[] = ['appraisal', 'comparable_sales', 'owner_estimate', 'automated_estimate'];

export default function ValuationScreen() {
  const { propertyId } = useLocalSearchParams<{ propertyId: string }>();
  const { t } = useTranslation();
  const property = useProperty(propertyId);
  const add = useAddValuation();
  const [value, setValue] = useState<string>();
  const [valuedOn, setValuedOn] = useState<string | undefined>(todayIso());
  const [kind, setKind] = useState<ValuationKind>('owner_estimate');
  const [source, setSource] = useState('');
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<{ value?: string; date?: string }>({});

  if (!property.isLoading && !property.data) return <NotFoundView />;
  const currency = property.data?.currency ?? '';

  const submit = async () => {
    const next: typeof errors = {};
    if (value === undefined) next.value = t('validation.required');
    else if (!D(value).greaterThan(0)) next.value = t('validation.must_be_positive');
    if (!valuedOn || !isIsoDate(valuedOn)) next.date = t('common.invalidDate');
    else if (valuedOn > todayIso()) next.date = t('validation.too_big');
    setErrors(next);
    if (Object.keys(next).length > 0 || !property.data) return;
    try {
      await add.mutateAsync({
        propertyId: property.data.id,
        value: value!,
        currency,
        kind,
        valuedOn: valuedOn!,
        source: source.trim() || undefined,
        note: note.trim() || undefined,
      });
      router.back();
    } catch (e) {
      reportError(e);
      Alert.alert(t('common.errorTitle'), t('common.errorBody'));
    }
  };

  return (
    <Screen
      underHeader
      footer={<Button label={t('common.save')} onPress={() => void submit()} loading={add.isPending} fullWidth testID="valuation-save" />}
      testID="valuation-screen"
    >
      <Section>
        <NumberField label={t('valuation.value')} value={value} onChange={setValue} suffix={currency} error={errors.value} testID="valuation-value" />
        <DateField label={t('valuation.date')} value={valuedOn} onChange={setValuedOn} error={errors.date} />
        <SelectField
          label={t('valuation.kind')}
          value={kind}
          searchable={false}
          options={KINDS.map((k) => ({ value: k, label: t(`valuationKind.${k}`) }))}
          onChange={(v) => setKind(v as ValuationKind)}
        />
        <TextField label={t('valuation.source')} hint={t('valuation.sourceHint')} value={source} onChangeText={setSource} />
        <TextField label={t('valuation.note')} value={note} onChangeText={setNote} multiline />
      </Section>
      <Card tone="muted">
        <Text variant="footnote" color="textSecondary">
          {t('valuation.appendOnly')}
        </Text>
      </Card>
    </Screen>
  );
}
