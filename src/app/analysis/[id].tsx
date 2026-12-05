/** A saved analysis: results, PDF export, comparison, and conversion into an owned property. */
import { router, Stack, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useMemo, useState } from 'react';
import { Alert, View } from 'react-native';

import { AnalysisHeader } from '@/components/analysis/AnalysisHeader';
import { ResultsView } from '@/components/analysis/ResultsView';
import { LoadingList, NotFoundView } from '@/components/common/StateViews';
import { Button, Card, ListRow, Screen, Section, SelectField, Text } from '@/components/ui';
import { todayIso } from '@/data/ids';
import { useAnalyses, useAnalysis, useDeleteAnalysis, useProperties, useSaveAnalysis, useSaveProperty } from '@/data/hooks';
import { OPPORTUNITY_STATUSES, type ListingOrigin, type OpportunityStatus, type SavedAnalysis } from '@/domain/types';
import { computeResults, defaultHorizon } from '@/features/analysis/compute';
import { draftFromAnalysis, useAnalysisDraft } from '@/features/analysis/draft';
import { analysisReportHtml, sharePdf } from '@/features/reports/pdf';
import { isSampleId } from '@/features/sample/sampleData';
import { openPaywall, usePlan } from '@/features/subscription/usePlan';
import { useFormat } from '@/hooks/useFormat';
import { useTranslation } from '@/i18n';
import { track } from '@/lib/analytics';
import { analyzeInvestment, D } from '@/lib/finance';
import { reportError } from '@/lib/monitoring';
import { useSettings } from '@/stores/settings';
import { useTheme } from '@/theme/ThemeProvider';

export default function AnalysisDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const analysis = useAnalysis(id);
  if (analysis.isLoading) {
    return (
      <Screen underHeader>
        <LoadingList />
      </Screen>
    );
  }
  if (!analysis.data) return <NotFoundView />;
  return (
    <>
      <Stack.Screen options={{ title: t('results.title') }} />
      <AnalysisDetail item={analysis.data} />
    </>
  );
}

function AnalysisDetail({ item }: { readonly item: SavedAnalysis }) {
  const { t } = useTranslation();
  const fmt = useFormat();
  const { spacing } = useTheme();
  const { isPro, limits } = usePlan();
  const reportingCurrency = useSettings((s) => s.reportingCurrency);
  const setDraft = useAnalysisDraft((s) => s.setDraft);
  const remove = useDeleteAnalysis();
  const saveAnalysis = useSaveAnalysis();
  const saveProperty = useSaveProperty();
  const properties = useProperties();
  const analyses = useAnalyses();
  const [exporting, setExporting] = useState(false);
  const sample = isSampleId(item.id);
  // The most recently updated other analysis that also started from a listing.
  const otherFromListing = useMemo(
    () =>
      (analyses.data ?? [])
        .filter((a) => a.id !== item.id && a.listingOrigin)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0],
    [analyses.data, item.id],
  );

  const edit = () => {
    const draft = draftFromAnalysis(item, reportingCurrency);
    // Editing a sample opens an editable copy.
    setDraft(sample ? { ...draft, id: undefined, isDemo: false, name: `${draft.name} (${t('common.sample')})` } : draft);
    router.push({ pathname: '/analysis/edit', params: { draft: '1' } });
  };

  const exportPdf = async () => {
    if (!isPro) {
      openPaywall('reports');
      return;
    }
    const outcome = computeResults({
      inputs: item.inputs,
      provenance: item.provenance,
      priceKind: item.priceKind,
      horizonYears: defaultHorizon(item.inputs, limits.projectionYears),
      withScenarios: false,
    });
    if (!outcome.ok) return;
    setExporting(true);
    try {
      await sharePdf(analysisReportHtml({ saved: item, results: outcome.results, t, fmt, today: todayIso() }), item.name);
      track('report_exported', { kind: 'analysis' });
    } catch (e) {
      reportError(e);
      Alert.alert(t('common.errorTitle'), t('common.errorBody'));
    } finally {
      setExporting(false);
    }
  };

  const confirmDelete = () =>
    Alert.alert(t('common.confirmDeleteTitle'), t('common.confirmDeleteBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: () => void remove.mutateAsync(item.id).then(() => router.back()),
      },
    ]);

  const changeStatus = (status: OpportunityStatus) => {
    const { createdAt: _c, updatedAt: _u, ...rest } = item;
    saveAnalysis.mutate({ ...rest, status });
  };

  const markPurchased = () => {
    const ownProperties = (properties.data ?? []).filter((p) => !p.isDemo).length;
    if (!isPro && ownProperties >= limits.portfolioProperties) {
      openPaywall('unlimited_properties');
      return;
    }
    Alert.alert(t('results.purchasedTitle'), t('results.purchasedBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.continue'),
        onPress: () =>
          void (async () => {
            const a = analyzeInvestment(item.inputs);
            const f = item.inputs.financing;
            const property = await saveProperty.mutateAsync({
              name: item.name,
              type: item.propertyType,
              country: item.country ?? '',
              city: item.city,
              neighborhood: item.neighborhood,
              address: item.address,
              currency: a.currency,
              purchaseDate: todayIso(),
              purchasePrice: D(item.inputs.purchasePrice).toString(),
              purchasePriceKind: item.priceKind,
              acquisitionCosts: a.acquisition.transactionCosts.plus(a.acquisition.initialCapex).toDecimalPlaces(2).toString(),
              ownershipShare: '1',
              areaSqm: item.inputs.areaSqm === undefined ? undefined : String(item.inputs.areaSqm),
              rooms: item.rooms,
              buildingYear: item.buildingYear,
              occupancy: 'vacant',
              monthlyRent: D(item.inputs.monthlyRent).toString(),
              monthlyOperatingExpenses: a.firstYear.operatingExpenses.dividedBy(12).toDecimalPlaces(2).toString(),
              mortgage:
                f && a.financing
                  ? {
                      originalPrincipal: a.financing.loanAmount.toDecimalPlaces(2).toString(),
                      annualRate: String(f.annualInterestRate),
                      termYears: f.termYears,
                      interestOnlyYears: f.interestOnlyYears,
                      startDate: todayIso(),
                      rateType: f.rateType ?? 'fixed',
                    }
                  : undefined,
              notes: item.notes,
            });
            if (!sample) {
              const { createdAt: _c, updatedAt: _u, ...rest } = item;
              await saveAnalysis.mutateAsync({ ...rest, status: 'purchased' });
            }
            track('property_added', { source: 'analysis' });
            router.replace({ pathname: '/property/edit', params: { id: property.id, next: 'detail' } });
          })().catch((e) => {
            reportError(e);
            Alert.alert(t('common.errorTitle'), t('common.errorBody'));
          }),
      },
    ]);
  };

  return (
    <Screen
      underHeader
      footer={
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <Button label={t('results.edit')} variant="secondary" icon="edit" onPress={edit} style={{ flex: 1 }} testID="analysis-edit" />
          <Button
            label={t('results.export')}
            icon="share"
            loading={exporting}
            onPress={() => void exportPdf()}
            style={{ flex: 1 }}
            testID="analysis-export"
          />
        </View>
      }
      testID="analysis-detail"
    >
      <ResultsView
        inputs={item.inputs}
        provenance={item.provenance}
        priceKind={item.priceKind}
        header={
          <AnalysisHeader
            name={item.name}
            propertyType={item.propertyType}
            country={item.country}
            city={item.city}
            priceKind={item.priceKind}
            isSample={sample}
            demoListing={item.listingOrigin?.kind === 'demo'}
          />
        }
      />
      {item.listingOrigin ? <ListingOriginCard origin={item.listingOrigin} /> : null}
      <Section style={{ marginTop: spacing.xxl }}>
        {!sample ? (
          <SelectField
            label={t('saved.changeStatus')}
            value={item.status}
            searchable={false}
            options={OPPORTUNITY_STATUSES.map((s) => ({ value: s, label: t(`opportunityStatus.${s}`) }))}
            onChange={(v) => changeStatus(v as OpportunityStatus)}
            testID="analysis-status"
          />
        ) : null}
        <Card padded={false} style={{ paddingHorizontal: spacing.lg }}>
          <ListRow
            icon="compare"
            title={t('results.addToCompare')}
            onPress={() => router.push({ pathname: '/compare', params: { ids: item.id } })}
          />
          {item.listingOrigin ? (
            <ListRow
              icon="search"
              title={t('listings.compareWithAnother')}
              subtitle={otherFromListing ? otherFromListing.name : t('listings.compareWithAnotherBody')}
              onPress={() =>
                otherFromListing
                  ? router.push({ pathname: '/compare', params: { ids: `${item.id},${otherFromListing.id}` } })
                  : router.push('/listings')
              }
              testID="analysis-compare-listing"
            />
          ) : null}
          <ListRow icon="portfolio" title={t('results.markPurchased')} onPress={markPurchased} testID="analysis-purchased" />
          <ListRow icon="learn" title={t('results.howCalculated')} onPress={() => router.push({ pathname: '/learn/[topic]', params: { topic: 'yields' } })} />
          {!sample ? (
            <ListRow icon="delete" title={t('results.delete')} destructive divider={false} onPress={confirmDelete} testID="analysis-delete" />
          ) : null}
        </Card>
      </Section>
    </Screen>
  );
}

/** Where the analysis's source data came from: the listing it was started from. */
function ListingOriginCard({ origin }: { readonly origin: ListingOrigin }) {
  const { t } = useTranslation();
  const fmt = useFormat();
  const { spacing } = useTheme();
  const url = origin.url;
  return (
    <Section title={t('listings.originTitle')} style={{ marginTop: spacing.xxl }}>
      <Card padded={false} style={{ paddingHorizontal: spacing.lg }} testID="analysis-listing-origin">
        <Text variant="footnote" color="textSecondary" style={{ paddingTop: spacing.md }}>
          {origin.kind === 'demo'
            ? t('listings.originDemo')
            : t('listings.originLive', { source: origin.sourceName, date: fmt.date(origin.retrievedAt) })}
        </Text>
        <ListRow
          icon="search"
          title={t('listings.viewListing')}
          onPress={() => router.push({ pathname: '/listings/[id]', params: { id: origin.listingId } })}
          divider={!!url}
        />
        {url ? (
          <ListRow icon="external" title={t('listings.openOriginal')} onPress={() => void WebBrowser.openBrowserAsync(url)} divider={false} />
        ) : null}
      </Card>
    </Section>
  );
}
