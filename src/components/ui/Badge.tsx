import { View } from 'react-native';

import { useTranslation } from '@/i18n';
import type { Provenance } from '@/lib/finance';
import { useTheme } from '@/theme/ThemeProvider';

import { Text } from './Text';

export type BadgeTone = 'neutral' | 'positive' | 'negative' | 'warning' | 'info' | 'accent';

export function Badge({ label, tone = 'neutral' }: { readonly label: string; readonly tone?: BadgeTone }) {
  const { colors, radii, spacing } = useTheme();
  const map = {
    neutral: { bg: colors.surfaceMuted, fg: colors.textSecondary },
    positive: { bg: colors.positiveSoft, fg: colors.positive },
    negative: { bg: colors.negativeSoft, fg: colors.negative },
    warning: { bg: colors.warningSoft, fg: colors.warning },
    info: { bg: colors.infoSoft, fg: colors.info },
    accent: { bg: colors.surfaceMuted, fg: colors.accentText },
  }[tone];
  return (
    <View
      style={{
        alignSelf: 'flex-start',
        backgroundColor: map.bg,
        borderRadius: radii.pill,
        paddingHorizontal: spacing.sm,
        paddingVertical: 3,
      }}
    >
      <Text variant="caption" style={{ color: map.fg }} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

const PROVENANCE_TONE: Record<Provenance, BadgeTone> = { confirmed: 'positive', estimate: 'info', assumption: 'warning' };

/** Shows whether a figure is a confirmed fact, an estimate or an assumption. */
export function ProvenanceBadge({ provenance }: { readonly provenance: Provenance }) {
  const { t } = useTranslation();
  return <Badge label={t(`provenance.${provenance}`)} tone={PROVENANCE_TONE[provenance]} />;
}
