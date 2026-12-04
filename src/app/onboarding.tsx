/**
 * First-run setup. Every question is optional; "Skip setup" is always one tap
 * away. Also reused from Profile to edit the investor profile (?edit=1).
 */
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Button, Chip, ChipGroup, Icon, NumberField, Screen, Segmented, SelectField, Text } from '@/components/ui';
import { brand } from '@/brand';
import { CURRENCIES, defaultCurrencyForCountry, flag } from '@/domain/reference';
import { PROPERTY_TYPES } from '@/domain/types';
import { useCountryOptions, useCurrencyOptions } from '@/hooks/useReferenceOptions';
import { useTranslation } from '@/i18n';
import { track } from '@/lib/analytics';
import { useProfile, type BudgetBand, type Experience, type Horizon, type Objective, type Ownership } from '@/stores/profile';
import { useSettings, type AppLanguage } from '@/stores/settings';
import { useTheme } from '@/theme/ThemeProvider';

const QUESTION_STEPS = ['basics', 'experience', 'objectives', 'budget', 'targets', 'ownership'] as const;
type Step = 'welcome' | (typeof QUESTION_STEPS)[number] | 'done';

const EXPERIENCES: readonly Experience[] = ['none', 'first_purchase', 'some', 'experienced', 'professional'];
const OBJECTIVES: readonly Objective[] = [
  'rental_income',
  'capital_growth',
  'diversification',
  'residency',
  'own_use',
  'retirement',
  'currency_hedge',
];
const BUDGETS: readonly BudgetBand[] = ['under_100k', '100k_250k', '250k_500k', '500k_1m', '1m_5m', 'over_5m'];
const HORIZONS: readonly Horizon[] = ['under_3', '3_5', '5_10', '10_20', 'over_20'];
const OWNERSHIP: readonly Ownership[] = ['none', 'one', 'two_to_five', 'six_plus'];

export default function OnboardingScreen() {
  const { edit } = useLocalSearchParams<{ edit?: string }>();
  const editing = edit === '1';
  const steps: readonly Step[] = editing ? QUESTION_STEPS : ['welcome', ...QUESTION_STEPS, 'done'];
  const [index, setIndex] = useState(0);
  const step = steps[index]!;
  const { t } = useTranslation();
  const { spacing, colors } = useTheme();

  const profile = useProfile();
  const settings = useSettings();
  const countryOptions = useCountryOptions();
  const currencyOptions = useCurrencyOptions();
  const [currencyTouched, setCurrencyTouched] = useState(false);

  const finish = (next?: () => void) => {
    if (editing) {
      router.back();
      return;
    }
    settings.completeOnboarding();
    track('onboarding_completed');
    router.replace('/(tabs)');
    next?.();
  };

  const questionNumber = QUESTION_STEPS.indexOf(step as (typeof QUESTION_STEPS)[number]);
  const isQuestion = questionNumber >= 0;
  const isLastQuestion = step === 'ownership';

  const footer =
    step === 'welcome' ? (
      <View style={{ gap: spacing.sm }}>
        <Button label={t('onboarding.welcome.start')} size="lg" fullWidth onPress={() => setIndex(1)} testID="onboarding-start" />
        <Button label={t('onboarding.welcome.tryCalculator')} variant="secondary" fullWidth onPress={() => router.push('/calculator')} />
        <Button label={t('onboarding.welcome.haveAccount')} variant="ghost" fullWidth onPress={() => router.push('/sign-in')} />
      </View>
    ) : step === 'done' ? (
      <View style={{ gap: spacing.sm }}>
        <Button
          label={t('onboarding.done.analyze')}
          size="lg"
          fullWidth
          icon="analyze"
          onPress={() => finish(() => router.push('/analysis/edit'))}
          testID="onboarding-analyze"
        />
        <Button label={t('onboarding.done.addProperty')} variant="secondary" fullWidth onPress={() => finish(() => router.push('/property/edit'))} />
        <Button
          label={t('onboarding.done.explore')}
          variant="ghost"
          fullWidth
          onPress={() => {
            settings.setShowSampleData(true);
            track('sample_data_enabled');
            finish();
          }}
          testID="onboarding-explore-sample"
        />
        <Button label={t('onboarding.done.home')} variant="ghost" fullWidth onPress={() => finish()} testID="onboarding-home" />
      </View>
    ) : (
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <Button label={t('common.back')} variant="secondary" onPress={() => (index === 0 ? router.back() : setIndex(index - 1))} style={{ flex: 1 }} />
        <Button
          label={isLastQuestion && editing ? t('common.done') : t('common.continue')}
          onPress={() => (isLastQuestion && editing ? finish() : setIndex(index + 1))}
          style={{ flex: 2 }}
          testID="onboarding-continue"
        />
      </View>
    );

  return (
    <Screen footer={footer} testID={`onboarding-${step}`}>
      {isQuestion ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.xl }}>
          <Text variant="caption" color="textSecondary">
            {t('onboarding.progress', { step: questionNumber + 1, total: QUESTION_STEPS.length })}
          </Text>
          {!editing ? (
            <Button label={t('onboarding.skipAll')} variant="ghost" size="sm" onPress={() => setIndex(steps.length - 1)} testID="onboarding-skip" />
          ) : null}
        </View>
      ) : null}
      {isQuestion ? (
        <View style={{ height: 3, backgroundColor: colors.surfaceMuted, borderRadius: 2, marginBottom: spacing.xl }}>
          <View
            style={{
              height: 3,
              width: `${((questionNumber + 1) / QUESTION_STEPS.length) * 100}%`,
              backgroundColor: colors.accent,
              borderRadius: 2,
            }}
          />
        </View>
      ) : null}

      {step === 'welcome' ? (
        <View style={{ gap: spacing.lg, paddingTop: spacing.xxl }}>
          <View style={{ gap: spacing.xxs }}>
            <Text variant="overline" color="accentText">
              {brand.appName} · {brand.tagline}
            </Text>
            <Text variant="caption" color="textTertiary">
              {brand.productDescription}
            </Text>
          </View>
          <Text variant="display">{t('onboarding.welcome.title')}</Text>
          <Text variant="body" color="textSecondary">
            {t('onboarding.welcome.body')}
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginTop: spacing.md }}>
            {(t('onboarding.welcome.steps', { returnObjects: true }) as readonly string[]).map((s, i, arr) => (
              <View key={s} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
                <Text variant="subhead">{s}</Text>
                {i < arr.length - 1 ? <Icon name="chevronRight" size={10} color={colors.textTertiary} /> : null}
              </View>
            ))}
          </View>
        </View>
      ) : null}

      {step === 'basics' ? (
        <Question title={t('onboarding.basics.title')} body={t('onboarding.basics.body')}>
          <SelectField
            label={t('onboarding.basics.country')}
            value={profile.countryOfResidence}
            options={countryOptions}
            testID="onboarding-country"
            onChange={(code) => {
              profile.update({ countryOfResidence: code });
              const currency = defaultCurrencyForCountry(code);
              if (!currencyTouched && currency && (CURRENCIES as readonly string[]).includes(currency)) {
                settings.setReportingCurrency(currency);
              }
            }}
          />
          <View style={{ gap: spacing.xs }}>
            <Text variant="subhead" color="textSecondary">
              {t('onboarding.basics.language')}
            </Text>
            <Segmented<'system' | AppLanguage>
              value={settings.language ?? 'system'}
              onChange={(v) => settings.setLanguage(v === 'system' ? null : v)}
              accessibilityLabel={t('onboarding.basics.language')}
              options={[
                { value: 'system', label: t('common.system') },
                { value: 'en', label: 'English' },
                { value: 'tr', label: 'Türkçe' },
              ]}
            />
          </View>
          <View style={{ gap: spacing.xs }}>
            <SelectField
              label={t('onboarding.basics.currency')}
              value={settings.reportingCurrency}
              options={currencyOptions}
              onChange={(c) => {
                setCurrencyTouched(true);
                settings.setReportingCurrency(c);
              }}
            />
            <Text variant="caption" color="textTertiary">
              {t('onboarding.basics.currencyHint')}
            </Text>
          </View>
        </Question>
      ) : null}

      {step === 'experience' ? (
        <Question title={t('onboarding.experience.title')}>
          <ChipGroup
            multiple={false}
            selected={profile.experience ? [profile.experience] : []}
            onChange={([v]) => profile.update({ experience: v })}
            options={EXPERIENCES.map((e) => ({ value: e, label: t(`onboarding.experience.${e}`) }))}
          />
        </Question>
      ) : null}

      {step === 'objectives' ? (
        <Question title={t('onboarding.objectives.title')} body={t('onboarding.objectives.body')}>
          <ChipGroup
            selected={profile.objectives}
            onChange={(objectives) => profile.update({ objectives })}
            options={OBJECTIVES.map((o) => ({ value: o, label: t(`onboarding.objectives.${o}`) }))}
          />
        </Question>
      ) : null}

      {step === 'budget' ? (
        <Question title={t('onboarding.budget.title')}>
          <View style={{ gap: spacing.sm }}>
            <Text variant="subhead" color="textSecondary">
              {t('onboarding.budget.budget')}
            </Text>
            <ChipGroup
              multiple={false}
              selected={profile.budget ? [profile.budget] : []}
              onChange={([v]) => profile.update({ budget: v })}
              options={BUDGETS.map((b) => ({ value: b, label: t(`onboarding.budget.${b}`) }))}
            />
          </View>
          <NumberField
            label={t('onboarding.budget.expectedYield')}
            hint={t('onboarding.budget.expectedYieldHint')}
            mode="percent"
            value={profile.expectedYield}
            onChange={(expectedYield) => profile.update({ expectedYield })}
            placeholder="6"
          />
          <View style={{ gap: spacing.sm }}>
            <Text variant="subhead" color="textSecondary">
              {t('onboarding.budget.horizon')}
            </Text>
            <ChipGroup
              multiple={false}
              selected={profile.horizon ? [profile.horizon] : []}
              onChange={([v]) => profile.update({ horizon: v })}
              options={HORIZONS.map((h) => ({ value: h, label: t(`onboarding.budget.${h}`) }))}
            />
          </View>
        </Question>
      ) : null}

      {step === 'targets' ? (
        <Question title={t('onboarding.targets.title')}>
          <View style={{ gap: spacing.sm }}>
            <SelectField
              label={t('onboarding.targets.countries')}
              value={undefined}
              placeholder={t('onboarding.targets.addCountry')}
              options={countryOptions.filter((o) => !profile.targetCountries.includes(o.value))}
              onChange={(code) => profile.update({ targetCountries: [...profile.targetCountries, code] })}
            />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
              {profile.targetCountries.map((code) => (
                <Chip
                  key={code}
                  selected
                  icon="close"
                  label={`${flag(code)} ${countryOptions.find((o) => o.value === code)?.label ?? code}`}
                  onPress={() => profile.update({ targetCountries: profile.targetCountries.filter((c) => c !== code) })}
                />
              ))}
            </View>
          </View>
          <View style={{ gap: spacing.sm }}>
            <Text variant="subhead" color="textSecondary">
              {t('onboarding.targets.propertyTypes')}
            </Text>
            <ChipGroup
              selected={profile.propertyTypes}
              onChange={(propertyTypes) => profile.update({ propertyTypes })}
              options={PROPERTY_TYPES.map((p) => ({ value: p, label: t(`propertyType.${p}`) }))}
            />
          </View>
        </Question>
      ) : null}

      {step === 'ownership' ? (
        <Question title={t('onboarding.ownership.title')} body={t('onboarding.ownership.body')}>
          <ChipGroup
            multiple={false}
            selected={profile.ownership ? [profile.ownership] : []}
            onChange={([v]) => profile.update({ ownership: v })}
            options={OWNERSHIP.map((o) => ({ value: o, label: t(`onboarding.ownership.${o}`) }))}
          />
        </Question>
      ) : null}

      {step === 'done' ? (
        <View style={{ gap: spacing.lg, paddingTop: spacing.xxl }}>
          <Icon name="checkCircle" size={40} color={colors.positive} />
          <Text variant="display">{t('onboarding.done.title')}</Text>
          <Text variant="body" color="textSecondary">
            {t('onboarding.done.body')}
          </Text>
        </View>
      ) : null}
    </Screen>
  );
}

function Question({ title, body, children }: { readonly title: string; readonly body?: string; readonly children: React.ReactNode }) {
  const { t } = useTranslation();
  const { spacing } = useTheme();
  return (
    <View style={{ gap: spacing.xl }}>
      <View style={{ gap: spacing.sm }}>
        <Text variant="title1" accessibilityRole="header">
          {title}
        </Text>
        <Text variant="callout" color="textSecondary">
          {body ?? t('onboarding.optionalNote')}
        </Text>
      </View>
      {children}
    </View>
  );
}
