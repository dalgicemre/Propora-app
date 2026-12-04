/** Record income received or an expense paid for a property. */
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert } from 'react-native';

import { NotFoundView } from '@/components/common/StateViews';
import { DateField, isIsoDate } from '@/components/forms/DateField';
import { Button, NumberField, Screen, Section, Segmented, SelectField, TextField } from '@/components/ui';
import { todayIso } from '@/data/ids';
import { useAddTransaction, useProperty } from '@/data/hooks';
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES, type TransactionCategory } from '@/domain/types';
import { useTranslation } from '@/i18n';
import { D } from '@/lib/finance';
import { reportError } from '@/lib/monitoring';

type Direction = 'income' | 'expense';

export default function TransactionScreen() {
  const params = useLocalSearchParams<{ propertyId: string; direction?: Direction; category?: string; amount?: string }>();
  const { t } = useTranslation();
  const property = useProperty(params.propertyId);
  const add = useAddTransaction();
  const [direction, setDirection] = useState<Direction>(params.direction === 'expense' ? 'expense' : 'income');
  const [category, setCategory] = useState<TransactionCategory>(
    (params.category as TransactionCategory | undefined) ?? (params.direction === 'expense' ? 'maintenance' : 'rent'),
  );
  const [amount, setAmount] = useState<string | undefined>(params.amount);
  const [occurredOn, setOccurredOn] = useState<string | undefined>(todayIso());
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<{ amount?: string; date?: string }>({});

  if (!property.isLoading && !property.data) return <NotFoundView />;
  const currency = property.data?.currency ?? '';
  const categories = direction === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;

  const changeDirection = (d: Direction) => {
    setDirection(d);
    setCategory(d === 'income' ? 'rent' : 'maintenance');
  };

  const submit = async () => {
    const next: typeof errors = {};
    if (amount === undefined) next.amount = t('validation.required');
    else if (!D(amount).greaterThan(0)) next.amount = t('validation.must_be_positive');
    if (!occurredOn || !isIsoDate(occurredOn)) next.date = t('common.invalidDate');
    setErrors(next);
    if (Object.keys(next).length > 0 || !property.data) return;
    try {
      await add.mutateAsync({
        propertyId: property.data.id,
        direction,
        category,
        amount: amount!,
        currency,
        occurredOn: occurredOn!,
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
      footer={<Button label={t('common.save')} onPress={() => void submit()} loading={add.isPending} fullWidth testID="transaction-save" />}
      testID="transaction-screen"
    >
      <Section>
        <Segmented
          value={direction}
          onChange={changeDirection}
          accessibilityLabel={t('transaction.title')}
          options={[
            { value: 'income', label: t('transaction.income') },
            { value: 'expense', label: t('transaction.expense') },
          ]}
        />
        <SelectField
          label={t('transaction.category')}
          value={category}
          searchable={false}
          options={categories.map((c) => ({ value: c, label: t(`transactionCategory.${c}`) }))}
          onChange={(v) => setCategory(v as TransactionCategory)}
        />
        <NumberField label={t('transaction.amount')} value={amount} onChange={setAmount} suffix={currency} error={errors.amount} testID="transaction-amount" />
        <DateField label={t('transaction.date')} value={occurredOn} onChange={setOccurredOn} error={errors.date} />
        <TextField label={t('transaction.note')} value={note} onChangeText={setNote} />
      </Section>
    </Screen>
  );
}
