/** Rent status for this month across let properties, from recorded transactions. */
import { router } from 'expo-router';
import { View } from 'react-native';

import { ErrorView, LoadingList } from '@/components/common/StateViews';
import { Badge, Button, Card, EmptyState, ListRow, Screen, Section, Text } from '@/components/ui';
import { todayIso } from '@/data/ids';
import { useProperties, useTransactions } from '@/data/hooks';
import { flag } from '@/domain/reference';
import { isSampleId } from '@/features/sample/sampleData';
import { useFormat } from '@/hooks/useFormat';
import { useTranslation } from '@/i18n';
import { D } from '@/lib/finance';
import { useTheme } from '@/theme/ThemeProvider';

export default function RentalsScreen() {
  const { t } = useTranslation();
  const fmt = useFormat();
  const { spacing } = useTheme();
  const properties = useProperties();
  const transactions = useTransactions();
  const month = todayIso().slice(0, 7);

  if (properties.isLoading || transactions.isLoading) {
    return (
      <Screen underHeader>
        <LoadingList />
      </Screen>
    );
  }
  if (properties.error || transactions.error) {
    return (
      <Screen underHeader>
        <ErrorView onRetry={() => void Promise.all([properties.refetch(), transactions.refetch()])} />
      </Screen>
    );
  }

  const all = properties.data ?? [];
  const lets = all.filter((p) => p.occupancy === 'let');
  const notLet = all.filter((p) => p.occupancy === 'vacant' || p.occupancy === 'under_renovation');
  const receivedThisMonth = (propertyId: string) =>
    (transactions.data ?? [])
      .filter((x) => x.propertyId === propertyId && x.category === 'rent' && x.occurredOn.startsWith(month))
      .reduce((acc, x) => acc.plus(x.amount), D(0));

  if (lets.length === 0 && notLet.length === 0) {
    return (
      <Screen underHeader>
        <EmptyState
          icon="payments"
          title={t('rentals.title')}
          body={t('rentals.empty')}
          actionLabel={t('portfolio.add')}
          onAction={() => router.push('/property/edit')}
        />
      </Screen>
    );
  }

  return (
    <Screen underHeader testID="rentals-screen">
      <Section title={t('rentals.subtitle')}>
        {lets.length === 0 ? (
          <Card tone="muted">
            <Text variant="footnote" color="textSecondary">
              {t('rentals.empty')}
            </Text>
          </Card>
        ) : (
          lets.map((p) => {
            const received = receivedThisMonth(p.id);
            const expected = D(p.monthlyRent ?? 0);
            const done = received.greaterThan(0);
            return (
              <Card key={p.id} testID={`rental-${p.id}`}>
                <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md }}>
                  <View style={{ flex: 1, gap: spacing.xs }}>
                    <Text variant="headline" numberOfLines={1}>{`${flag(p.country)} ${p.name}`}</Text>
                    <Text variant="footnote" color="textSecondary">
                      {[
                        expected.greaterThan(0) ? `${fmt.money(expected, p.currency)} ${t('common.perMonth')}` : undefined,
                        p.rentDueDay ? t('rentals.due', { day: p.rentDueDay }) : undefined,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </Text>
                  </View>
                  <Badge
                    label={done ? `${t('rentals.received')} · ${fmt.money(received, p.currency, { wholeUnits: true })}` : t('rentals.notRecorded')}
                    tone={done ? 'positive' : 'warning'}
                  />
                </View>
                {!done && !isSampleId(p.id) ? (
                  <Button
                    label={t('rentals.recordRent')}
                    variant="secondary"
                    size="sm"
                    icon="add"
                    style={{ marginTop: spacing.md }}
                    onPress={() =>
                      router.push({
                        pathname: '/property/transaction',
                        params: {
                          propertyId: p.id,
                          direction: 'income',
                          category: 'rent',
                          ...(expected.greaterThan(0) ? { amount: expected.toString() } : {}),
                        },
                      })
                    }
                    testID={`rental-record-${p.id}`}
                  />
                ) : null}
              </Card>
            );
          })
        )}
      </Section>

      {notLet.length > 0 ? (
        <Section title={t('rentals.vacant')}>
          <Card padded={false} style={{ paddingHorizontal: spacing.lg }}>
            {notLet.map((p, i) => (
              <ListRow
                key={p.id}
                title={`${flag(p.country)} ${p.name}`}
                subtitle={t(`occupancy.${p.occupancy}`)}
                onPress={() => router.push({ pathname: '/property/[id]', params: { id: p.id } })}
                divider={i < notLet.length - 1}
              />
            ))}
          </Card>
        </Section>
      ) : null}
    </Screen>
  );
}
