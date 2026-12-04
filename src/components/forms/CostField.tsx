import { View } from 'react-native';

import { NumberField, Segmented } from '@/components/ui';
import type { CostDraft } from '@/features/analysis/draft';
import { useTranslation } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';

export interface CostFieldProps {
  readonly label: string;
  readonly value: CostDraft;
  readonly onChange: (value: CostDraft) => void;
  readonly currency: string;
  readonly hint?: string;
  readonly error?: string | null;
  /** Shown after the amount, e.g. "per year". */
  readonly period?: string;
  readonly testID?: string;
}

/** A cost entered as a fixed amount or as a percentage of a stated base. */
export function CostField({ label, value, onChange, currency, hint, error, period, testID }: CostFieldProps) {
  const { t } = useTranslation();
  const { spacing } = useTheme();
  const percent = value.mode === 'percent';
  return (
    <View style={{ gap: spacing.xs }}>
      <NumberField
        key={value.mode}
        label={label}
        hint={hint}
        error={error}
        testID={testID}
        mode={percent ? 'percent' : 'amount'}
        value={value.value}
        onChange={(v) => onChange({ ...value, value: v })}
        suffix={percent ? `% ${t(`costBase.${value.base}`)}` : period ? `${currency} ${period}` : currency}
        accessory={
          <View style={{ width: 132 }}>
            <Segmented
              size="sm"
              accessibilityLabel={label}
              value={value.mode}
              onChange={(mode) => onChange({ ...value, mode, value: undefined })}
              options={[
                { value: 'fixed', label: t('analyzer.fixed') },
                { value: 'percent', label: t('analyzer.percent') },
              ]}
            />
          </View>
        }
      />
    </View>
  );
}
