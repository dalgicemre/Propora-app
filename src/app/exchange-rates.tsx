/**
 * Exchange rates entered by the user, each with the date it applies to.
 * Totals in other currencies are converted only with these rates; no rate is
 * fetched or guessed.
 */
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { DateField, isIsoDate } from '@/components/forms/DateField';
import { Badge, Button, Card, Chip, NumberField, Screen, Section, SelectField, Text } from '@/components/ui';
import { todayIso } from '@/data/ids';
import { usePortfolio } from '@/features/portfolio/usePortfolio';
import { useFormat } from '@/hooks/useFormat';
import { useCurrencyOptions } from '@/hooks/useReferenceOptions';
import { useTranslation } from '@/i18n';
import { D } from '@/lib/finance';
import { useSettings } from '@/stores/settings';
import { useTheme } from '@/theme/ThemeProvider';

const STALE_DAYS = 30;

function daysBetween(from: string, to: string): number {
  const ms = Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`);
  return Math.floor(ms / 86_400_000);
}

export default function ExchangeRatesScreen() {
  const { t } = useTranslation();
  const fmt = useFormat();
  const { colors, spacing } = useTheme();
  const currencyOptions = useCurrencyOptions();
  const reportingCurrency = useSettings((s) => s.reportingCurrency);
  const rates = useSettings((s) => s.fxRates);
  const upsert = useSettings((s) => s.upsertFxRate);
  const remove = useSettings((s) => s.removeFxRate);
  const portfolio = usePortfolio();
  const missing = (portfolio.data?.summary.unconvertedCurrencies ?? []).filter((c) => !rates.some((r) => r.base === c || r.quote === c));

  const [base, setBase] = useState<string | undefined>(missing[0]);
  const [quote, setQuote] = useState(reportingCurrency);
  const [rate, setRate] = useState<string>();
  const [asOf, setAsOf] = useState<string | undefined>(todayIso());
  const [errors, setErrors] = useState<{ base?: string; rate?: string; date?: string }>({});
  const today = todayIso();

  const add = () => {
    const next: typeof errors = {};
    if (!base) next.base = t('validation.required');
    else if (base === quote) next.base = t('validation.invalid_currency');
    if (rate === undefined) next.rate = t('validation.required');
    else if (!D(rate).greaterThan(0)) next.rate = t('validation.must_be_positive');
    if (!asOf || !isIsoDate(asOf)) next.date = t('common.invalidDate');
    else if (asOf > today) next.date = t('validation.too_big');
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    upsert({ base: base!, quote, rate: rate!, asOf: asOf!, source: 'user' });
    setRate(undefined);
    setBase(undefined);
  };

  const sorted = [...rates].sort((a, b) => `${a.base}${a.quote}`.localeCompare(`${b.base}${b.quote}`));

  return (
    <Screen underHeader testID="exchange-rates-screen">
      <Text color="textSecondary" style={{ marginBottom: spacing.xl }}>
        {t('settings.exchangeRatesBody')}
      </Text>

      {sorted.length > 0 ? (
        <Section>
          <Card padded={false} style={{ paddingHorizontal: spacing.lg }}>
            {sorted.map((r, i) => {
              const stale = daysBetween(r.asOf, today) > STALE_DAYS;
              return (
                <View
                  key={`${r.base}-${r.quote}`}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md, borderBottomWidth: i < sorted.length - 1 ? 1 : 0, borderBottomColor: colors.border }}
                >
                  <View style={{ flex: 1, gap: spacing.xs }}>
                    <Text variant="headline">{t('settings.rateLine', { base: r.base, quote: r.quote, rate: fmt.number(r.rate, 4) })}</Text>
                    <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'center' }}>
                      <Text variant="caption" color="textSecondary">
                        {t('settings.rateAsOf', { date: fmt.date(r.asOf) })}
                      </Text>
                      {stale ? <Badge label={t('settings.staleRate')} tone="warning" /> : null}
                    </View>
                  </View>
                  <Pressable
                    onPress={() => remove(r.base, r.quote)}
                    accessibilityRole="button"
                    accessibilityLabel={`${t('common.delete')} ${r.base}/${r.quote}`}
                    hitSlop={12}
                  >
                    <Text variant="footnote" color="negative">
                      {t('common.delete')}
                    </Text>
                  </Pressable>
                </View>
              );
            })}
          </Card>
        </Section>
      ) : null}

      <Section title={t('settings.addRate')}>
        {missing.length > 0 ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
            {missing.map((c) => (
              <Chip key={c} label={`${c} → ${quote}`} selected={base === c} onPress={() => setBase(c)} />
            ))}
          </View>
        ) : null}
        <View style={{ flexDirection: 'row', gap: spacing.md }}>
          <View style={{ flex: 1 }}>
            <SelectField label={t('settings.rateFrom')} value={base} options={currencyOptions} onChange={setBase} error={errors.base} testID="fx-base" />
          </View>
          <View style={{ flex: 1 }}>
            <SelectField label={t('settings.rateTo')} value={quote} options={currencyOptions} onChange={setQuote} />
          </View>
        </View>
        <NumberField
          label={t('settings.rateValue')}
          hint={base ? t('settings.rateLine', { base, quote, rate: '…' }) : undefined}
          value={rate}
          onChange={setRate}
          suffix={quote}
          error={errors.rate}
          testID="fx-rate"
        />
        <DateField label={t('settings.rateDate')} value={asOf} onChange={setAsOf} error={errors.date} />
        <Button label={t('settings.addRate')} icon="add" onPress={add} testID="fx-add" />
      </Section>
    </Screen>
  );
}
