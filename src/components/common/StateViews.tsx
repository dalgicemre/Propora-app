import { View } from 'react-native';

import { EmptyState, SkeletonCard } from '@/components/ui';
import { useTranslation } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';

export function LoadingList({ count = 3 }: { readonly count?: number }) {
  const { spacing } = useTheme();
  return (
    <View style={{ gap: spacing.md }} accessibilityLabel="Loading" accessibilityRole="progressbar">
      {Array.from({ length: count }, (_, i) => (
        <SkeletonCard key={i} />
      ))}
    </View>
  );
}

export function ErrorView({ onRetry }: { readonly onRetry?: () => void }) {
  const { t } = useTranslation();
  return (
    <EmptyState
      icon="warning"
      title={t('common.errorTitle')}
      body={t('common.errorBody')}
      actionLabel={onRetry ? t('common.retry') : undefined}
      onAction={onRetry}
    />
  );
}

export function NotFoundView() {
  const { t } = useTranslation();
  return <EmptyState icon="search" title={t('common.errorTitle')} body={t('errors.notFound')} />;
}
