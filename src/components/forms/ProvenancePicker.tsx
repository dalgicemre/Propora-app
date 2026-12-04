import { Segmented } from '@/components/ui';
import { useTranslation } from '@/i18n';
import type { Provenance } from '@/lib/finance';

/** Tags an input as confirmed, estimate or assumption. Untagged values count as estimates. */
export function ProvenancePicker({
  value,
  onChange,
}: {
  readonly value: Provenance | undefined;
  readonly onChange: (value: Provenance) => void;
}) {
  const { t } = useTranslation();
  return (
    <Segmented
      size="sm"
      accessibilityLabel={t('provenance.label')}
      value={value ?? 'estimate'}
      onChange={onChange}
      options={[
        { value: 'confirmed', label: t('provenance.confirmed') },
        { value: 'estimate', label: t('provenance.estimate') },
        { value: 'assumption', label: t('provenance.assumption') },
      ]}
    />
  );
}
