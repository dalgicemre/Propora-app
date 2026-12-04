/**
 * An owned property: value and valuation history (append-only), mortgage,
 * actual income and expenses, documents and photos.
 */
import { Image } from 'expo-image';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, Pressable, View } from 'react-native';

import { LineChart } from '@/components/charts';
import { KeyValue } from '@/components/common/KeyValue';
import { ProGate } from '@/components/common/ProGate';
import { LoadingList, NotFoundView } from '@/components/common/StateViews';
import { Badge, Button, Card, Disclaimer, ListRow, MetricGrid, MetricTile, Screen, Section, Text } from '@/components/ui';
import { todayIso } from '@/data/ids';
import {
  useDeleteDocument,
  useDeleteProperty,
  useDeleteTransaction,
  useDeleteValuation,
  useDocuments,
  useProperty,
  useTransactions,
  useValuations,
} from '@/data/hooks';
import { countryName, flag } from '@/domain/reference';
import { paymentsMade, positionFor, transactionTotals } from '@/domain/portfolio';
import type { Property, PropertyDocument, Transaction, Valuation } from '@/domain/types';
import { openDocument, removeFiles, useFileUrl } from '@/features/documents/files';
import { isSampleId } from '@/features/sample/sampleData';
import { usePlan } from '@/features/subscription/usePlan';
import { useFormat } from '@/hooks/useFormat';
import { useTranslation } from '@/i18n';
import { D } from '@/lib/finance';
import { reportError } from '@/lib/monitoring';
import { useTheme } from '@/theme/ThemeProvider';

/** Same calendar date one year earlier. */
function yearBefore(iso: string): string {
  const [y, m, d] = iso.split('-');
  return `${Number(y) - 1}-${m}-${d === '29' && m === '02' ? '28' : d}`;
}

export default function PropertyDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const property = useProperty(id);
  if (property.isLoading) {
    return (
      <Screen underHeader>
        <LoadingList />
      </Screen>
    );
  }
  if (!property.data) return <NotFoundView />;
  return <PropertyDetail property={property.data} />;
}

function PropertyDetail({ property: p }: { readonly property: Property }) {
  const { t } = useTranslation();
  const fmt = useFormat();
  const { colors, spacing } = useTheme();
  const { isPro } = usePlan();
  const sample = isSampleId(p.id);
  const today = todayIso();
  const valuations = useValuations(p.id);
  const transactions = useTransactions(p.id);
  const documents = useDocuments(sample ? undefined : p.id);
  const deleteProperty = useDeleteProperty();
  const deleteValuation = useDeleteValuation();
  const deleteTransaction = useDeleteTransaction();
  const deleteDocument = useDeleteDocument();
  const [deleting, setDeleting] = useState(false);

  const c = p.currency;
  const position = useMemo(() => positionFor(p, valuations.data ?? [], today), [p, valuations.data, today]);
  const totals = useMemo(() => transactionTotals(transactions.data ?? [], yearBefore(today), today), [transactions.data, today]);
  const history = (valuations.data ?? []).filter((v) => v.propertyId === p.id);
  const txs = [...(transactions.data ?? [])].sort((a, b) => b.occurredOn.localeCompare(a.occurredOn));
  const docs = documents.data ?? [];
  const photos = docs.filter((d) => d.kind === 'photo');
  const files = docs.filter((d) => d.kind !== 'photo');
  const sharePart = D(p.ownershipShare).lessThan(1);

  const money = (v: Parameters<typeof fmt.money>[0]) => fmt.money(v, c, { wholeUnits: true });
  const location = [p.neighborhood, p.city, countryName(p.country, fmt.locale)].filter(Boolean).join(', ');

  const confirm = (onConfirm: () => Promise<unknown>) =>
    Alert.alert(t('common.confirmDeleteTitle'), t('common.confirmDeleteBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: () =>
          void onConfirm().catch((e) => {
            reportError(e);
            Alert.alert(t('common.errorTitle'), t('common.errorBody'));
          }),
      },
    ]);

  const removeProperty = () =>
    Alert.alert(t('property.delete'), t('property.deleteBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: () =>
          void (async () => {
            setDeleting(true);
            try {
              // Files first, so no orphaned files remain in storage.
              await removeFiles(docs);
              await deleteProperty.mutateAsync(p.id);
              router.back();
            } catch (e) {
              reportError(e);
              Alert.alert(t('common.errorTitle'), t('common.errorBody'));
            } finally {
              setDeleting(false);
            }
          })(),
      },
    ]);

  const removeDocument = (d: PropertyDocument) =>
    confirm(async () => {
      await removeFiles([d]);
      await deleteDocument.mutateAsync(d.id);
    });

  const open = (d: PropertyDocument) =>
    void openDocument(d).catch((e) => {
      reportError(e);
      Alert.alert(t('documents.openFailed'));
    });

  return (
    <Screen underHeader testID="property-detail">
      <Stack.Screen
        options={{
          title: p.name,
          headerRight: sample
            ? undefined
            : () => (
                <Pressable
                  onPress={() => router.push({ pathname: '/property/edit', params: { id: p.id } })}
                  accessibilityRole="button"
                  accessibilityLabel={t('property.editTitle')}
                  hitSlop={12}
                  testID="property-edit-button"
                >
                  <Text variant="callout" color="accentText">
                    {t('common.edit')}
                  </Text>
                </Pressable>
              ),
        }}
      />

      <View style={{ gap: spacing.sm, marginBottom: spacing.xl }}>
        <Text variant="title1">{`${flag(p.country)} ${p.name}`}</Text>
        <Text color="textSecondary">{[t(`propertyType.${p.type}`), location].filter(Boolean).join(' · ')}</Text>
        <View style={{ flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' }}>
          <Badge label={t(`occupancy.${p.occupancy}`)} tone={p.occupancy === 'let' ? 'positive' : 'neutral'} />
          {sharePart ? <Badge label={t('portfolio.sharePercent', { value: fmt.percent(p.ownershipShare, 0) })} tone="info" /> : null}
          {sample ? <Badge label={t('common.sample')} tone="warning" /> : null}
        </View>
      </View>

      <Section title={t('property.figures')}>
        <Card>
          <MetricTile
            label={t('metrics.marketValue')}
            value={money(position.marketValue)}
            caption={
              position.latestValuation
                ? t('property.basisValuation', { date: fmt.date(position.latestValuation.valuedOn) })
                : t('property.basisPurchase')
            }
            size="lg"
            testID="property-value"
          />
          <View style={{ height: spacing.lg }} />
          <MetricGrid>
            <MetricTile label={t('metrics.equity')} value={money(position.equity)} />
            <MetricTile label={t('metrics.loanBalance')} value={money(position.loanBalance)} />
            <MetricTile
              label={t('metrics.monthlyCashFlow')}
              value={fmt.money(position.monthlyNetCashFlow, c, { signed: true, wholeUnits: true })}
              tone={position.monthlyNetCashFlow.isNegative() ? 'negative' : 'default'}
            />
            <MetricTile
              label={t('metrics.unrealizedGain')}
              value={fmt.money(position.unrealizedGain, c, { signed: true, wholeUnits: true })}
              tone={position.unrealizedGain.isNegative() ? 'negative' : 'default'}
            />
          </MetricGrid>
          {sharePart ? (
            <Text variant="caption" color="textTertiary" style={{ marginTop: spacing.md }}>
              {t('portfolio.sharePercent', { value: fmt.percent(p.ownershipShare, 0) })}
            </Text>
          ) : null}
        </Card>
      </Section>

      <Section
        title={t('property.valuations')}
        actionLabel={sample ? undefined : t('property.addValuation')}
        onAction={() => router.push({ pathname: '/property/valuation', params: { propertyId: p.id } })}
      >
        {history.length >= 2 ? (
          <Card>
            <LineChart
              data={history.map((v) => ({ label: v.valuedOn.slice(0, 7), value: Number(D(v.value).times(p.ownershipShare)) }))}
              formatValue={(v) => fmt.money(v, c, { compact: true })}
              accessibilityLabel={t('property.valuations')}
              color={colors.chart[0]}
            />
          </Card>
        ) : null}
        {history.length === 0 ? (
          <Card tone="muted">
            <Text variant="footnote" color="textSecondary">
              {t('property.valuationsEmpty')}
            </Text>
          </Card>
        ) : (
          <Card padded={false} style={{ paddingHorizontal: spacing.lg }}>
            {[...history].reverse().map((v, i) => (
              <ValuationRow
                key={v.id}
                v={v}
                divider={i < history.length - 1}
                onPress={sample ? undefined : () => confirm(() => deleteValuation.mutateAsync(v.id))}
              />
            ))}
          </Card>
        )}
      </Section>

      {p.mortgage ? (
        <Section title={t('property.mortgage')}>
          <Card>
            {p.mortgage.lender ? <KeyValue label={t('property.lender')} value={p.mortgage.lender} /> : null}
            <KeyValue label={t('property.fields.principal')} value={money(D(p.mortgage.originalPrincipal).times(p.ownershipShare))} />
            <KeyValue
              label={t('property.fields.rate')}
              value={`${fmt.percent(p.mortgage.annualRate)} · ${t(p.mortgage.rateType === 'fixed' ? 'analyzer.fixedRate' : 'analyzer.variableRate')}`}
            />
            <KeyValue label={t('property.fields.term')} value={t('common.years', { count: p.mortgage.termYears })} />
            <KeyValue
              label={t('property.paymentsMade')}
              value={`${Math.min(paymentsMade(p.mortgage.startDate, today), p.mortgage.termYears * 12)} / ${p.mortgage.termYears * 12}`}
            />
            <KeyValue label={t('metrics.monthlyPayment')} value={fmt.money(position.monthlyDebtService, c)} />
            <KeyValue label={t('metrics.loanBalance')} value={money(position.loanBalance)} emphasis />
          </Card>
        </Section>
      ) : null}

      <Section
        title={t('property.rental')}
        caption={t('property.last12')}
        actionLabel={sample ? undefined : t('property.addTransaction')}
        onAction={() => router.push({ pathname: '/property/transaction', params: { propertyId: p.id } })}
      >
        <Card>
          <KeyValue label={t('property.income')} value={fmt.money(totals.income, c)} tone="positive" />
          <KeyValue label={t('property.expenses')} value={fmt.money(totals.expenses.negated(), c)} />
          <KeyValue label={t('property.net')} value={fmt.money(totals.net, c, { signed: true })} emphasis tone={totals.net.isNegative() ? 'negative' : 'default'} />
        </Card>
        {txs.length === 0 ? (
          <Card tone="muted">
            <Text variant="footnote" color="textSecondary">
              {t('property.transactionsEmpty')}
            </Text>
          </Card>
        ) : (
          <Card padded={false} style={{ paddingHorizontal: spacing.lg }}>
            {txs.slice(0, 12).map((tx, i, arr) => (
              <TransactionRow
                key={tx.id}
                tx={tx}
                divider={i < arr.length - 1}
                onPress={sample ? undefined : () => confirm(() => deleteTransaction.mutateAsync(tx.id))}
              />
            ))}
          </Card>
        )}
      </Section>

      <Section title={t('property.documents')}>
        {sample ? (
          <Card tone="muted">
            <Text variant="footnote" color="textSecondary">
              {t('common.sampleReadOnly')}
            </Text>
          </Card>
        ) : !isPro && docs.length === 0 ? (
          <ProGate feature="documents" message={t('property.documentsLocked')} />
        ) : (
          // Without the paid plan, existing files stay viewable and deletable
          // (e.g. after a subscription ends); only adding new ones is locked.
          <>
            {photos.length > 0 ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                {photos.map((d) => (
                  <PhotoThumb key={d.id} doc={d} onPress={() => open(d)} onLongPress={() => removeDocument(d)} />
                ))}
              </View>
            ) : null}
            {files.length > 0 ? (
              <Card padded={false} style={{ paddingHorizontal: spacing.lg }}>
                {files.map((d, i) => (
                  <ListRow
                    key={d.id}
                    icon="document"
                    title={d.name}
                    subtitle={[t(`documentKind.${d.kind}`), d.expiresOn ? t('property.expires', { date: fmt.date(d.expiresOn) }) : undefined]
                      .filter(Boolean)
                      .join(' · ')}
                    onPress={() => open(d)}
                    trailing={
                      <Pressable
                        onPress={() => removeDocument(d)}
                        accessibilityRole="button"
                        accessibilityLabel={`${t('common.delete')} ${d.name}`}
                        hitSlop={12}
                      >
                        <Text variant="footnote" color="negative">
                          {t('common.delete')}
                        </Text>
                      </Pressable>
                    }
                    divider={i < files.length - 1}
                  />
                ))}
              </Card>
            ) : photos.length === 0 ? (
              <Card tone="muted">
                <Text variant="footnote" color="textSecondary">
                  {t('property.documentsEmpty')}
                </Text>
              </Card>
            ) : null}
            {isPro ? (
              <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                <Button
                  label={t('property.addDocument')}
                  variant="secondary"
                  icon="document"
                  size="sm"
                  style={{ flex: 1 }}
                  onPress={() => router.push({ pathname: '/property/document', params: { propertyId: p.id } })}
                  testID="property-add-document"
                />
                <Button
                  label={t('property.addPhoto')}
                  variant="secondary"
                  icon="photo"
                  size="sm"
                  style={{ flex: 1 }}
                  onPress={() => router.push({ pathname: '/property/document', params: { propertyId: p.id, photo: '1' } })}
                />
              </View>
            ) : (
              <ProGate feature="documents" message={t('property.documentsLocked')} />
            )}
          </>
        )}
      </Section>

      {p.agentContact || p.notes ? (
        <Section title={t('property.notes')}>
          <Card>
            {p.agentContact ? <KeyValue label={t('property.agent')} value={p.agentContact} /> : null}
            {p.notes ? <Text>{p.notes}</Text> : null}
          </Card>
        </Section>
      ) : null}

      {sample ? <Disclaimer variant="demo" /> : (
        <Button label={t('property.delete')} variant="destructive" icon="delete" loading={deleting} onPress={removeProperty} testID="property-delete" />
      )}
    </Screen>
  );
}

function ValuationRow({ v, divider, onPress }: { readonly v: Valuation; readonly divider: boolean; readonly onPress?: () => void }) {
  const { t } = useTranslation();
  const fmt = useFormat();
  return (
    <ListRow
      title={fmt.money(v.value, v.currency, { wholeUnits: true })}
      subtitle={[fmt.date(v.valuedOn), t(`valuationKind.${v.kind}`), v.source].filter(Boolean).join(' · ')}
      onPress={onPress}
      showChevron={false}
      divider={divider}
    />
  );
}

function TransactionRow({ tx, divider, onPress }: { readonly tx: Transaction; readonly divider: boolean; readonly onPress?: () => void }) {
  const { t } = useTranslation();
  const fmt = useFormat();
  const income = tx.direction === 'income';
  return (
    <ListRow
      title={t(`transactionCategory.${tx.category}`)}
      subtitle={[fmt.date(tx.occurredOn), tx.note].filter(Boolean).join(' · ')}
      value={fmt.money(income ? tx.amount : D(tx.amount).negated(), tx.currency, { signed: true })}
      valueTone={income ? 'positive' : 'default'}
      onPress={onPress}
      showChevron={false}
      divider={divider}
    />
  );
}

function PhotoThumb({ doc, onPress, onLongPress }: { readonly doc: PropertyDocument; readonly onPress: () => void; readonly onLongPress: () => void }) {
  const { colors, radii } = useTheme();
  const url = useFileUrl(doc.storagePath);
  return (
    <Pressable onPress={onPress} onLongPress={onLongPress} accessibilityRole="imagebutton" accessibilityLabel={doc.name}>
      <Image
        source={url.data ? { uri: url.data } : undefined}
        style={{ width: 96, height: 96, borderRadius: radii.md, backgroundColor: colors.surfaceMuted }}
        contentFit="cover"
        transition={150}
      />
    </Pressable>
  );
}
