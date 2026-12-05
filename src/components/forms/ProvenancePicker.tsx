import { Segmented } from '@/components/ui';
import { useTranslation } from '@/i18n';
import type { Provenance } from '@/lib/finance';

/**
 * Tags an input as confirmed, estimate or assumption. Untagged values count as
 * estimates. "From listing" is offered only for a value that came from a
 * property listing, so it stays visible until the user re-tags the value.
 */
export function ProvenancePicker({
  value,
  onChange,
}: {
  readonly value: Provenance | undefined;
  readonly onChange: (value: Provenance) => void;
}) {
  const { t } = useTranslation();
  const options: { value: Provenance; label: string }[] = [
    { value: 'confirmed', label: t('provenance.confirmed') },
    ...(value === 'listing' ? [{ value: 'listing' as const, label: t('provenance.listing') }] : []),
    { value: 'estimate', label: t('provenance.estimate') },
    { value: 'assumption', label: t('provenance.assumption') },
  ];
  return (
    <Segmented
      size="sm"
      accessibilityLabel={t('provenance.label')}
      value={value ?? 'estimate'}
      onChange={onChange}
      options={options}
    />
  );
}
