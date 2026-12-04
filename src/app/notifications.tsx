/**
 * Upcoming rent days, loan payments and document expiry dates, calculated
 * from the user's own records. Nothing is fetched from outside.
 */
import { router } from 'expo-router';
import { useMemo } from 'react';

import { ErrorView, LoadingList } from '@/components/common/StateViews';
import { Card, EmptyState, ListRow, Screen, Section, Text } from '@/components/ui';
import { todayIso } from '@/data/ids';
import { useAllDocuments } from '@/data/hooks';
import { usePortfolio } from '@/features/portfolio/usePortfolio';
import { isSampleId } from '@/features/sample/sampleData';
import { useFormat } from '@/hooks/useFormat';
import { useTranslation } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';

const EXPIRY_WINDOW_DAYS = 60;

function addDays(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

interface Item {
  readonly key: string;
  readonly propertyId: string;
  readonly title: string;
  readonly subtitle: string;
  readonly dueOn: string;
  readonly value?: string;
}

export default function NotificationsScreen() {
  const { t } = useTranslation();
  const fmt = useFormat();
  const { spacing } = useTheme();
  const portfolio = usePortfolio();
  const today = todayIso();
  const ownIds = useMemo(
    () => (portfolio.data?.summary.positions ?? []).map((p) => p.property.id).filter((id) => !isSampleId(id)),
    [portfolio.data],
  );
  const documents = useAllDocuments(ownIds);

  const items = useMemo<Item[]>(() => {
    if (!portfolio.data) return [];
    const names = new Map(portfolio.data.summary.positions.map((p) => [p.property.id, p.property.name]));
    const upcoming: Item[] = portfolio.data.upcoming.map((u) => ({
      key: `${u.kind}-${u.propertyId}`,
      propertyId: u.propertyId,
      title: t(`notifications.${u.kind}`),
      subtitle: u.propertyName,
      dueOn: u.dueOn,
      value: fmt.money(u.amount, u.currency),
    }));
    const limit = addDays(today, EXPIRY_WINDOW_DAYS);
    const expiring: Item[] = (documents.data ?? [])
      .filter((d) => d.expiresOn && d.expiresOn >= today && d.expiresOn <= limit)
      .map((d) => ({
        key: `doc-${d.id}`,
        propertyId: d.propertyId,
        title: t('notifications.document_expiry', { kind: t(`documentKind.${d.kind}`) }),
        subtitle: `${d.name} · ${names.get(d.propertyId) ?? ''}`,
        dueOn: d.expiresOn!,
      }));
    return [...upcoming, ...expiring].sort((a, b) => a.dueOn.localeCompare(b.dueOn));
  }, [portfolio.data, documents.data, today, t, fmt]);

  if (portfolio.isLoading) {
    return (
      <Screen underHeader>
        <LoadingList />
      </Screen>
    );
  }
  if (portfolio.error) {
    return (
      <Screen underHeader>
        <ErrorView onRetry={() => void portfolio.refetch()} />
      </Screen>
    );
  }

  return (
    <Screen underHeader testID="notifications-screen">
      {items.length === 0 ? (
        <EmptyState icon="notifications" title={t('notifications.title')} body={t('notifications.empty')} />
      ) : (
        <Section>
          <Card padded={false} style={{ paddingHorizontal: spacing.lg }}>
            {items.map((item, i) => (
              <ListRow
                key={item.key}
                icon="calendar"
                title={`${fmt.date(item.dueOn)} · ${item.title}`}
                subtitle={item.subtitle}
                value={item.value}
                onPress={() => router.push({ pathname: '/property/[id]', params: { id: item.propertyId } })}
                divider={i < items.length - 1}
              />
            ))}
          </Card>
        </Section>
      )}
      <Text variant="caption" color="textTertiary">
        {t('notifications.note')}
      </Text>
    </Screen>
  );
}
