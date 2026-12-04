import { useState } from 'react';

import { TextField } from '@/components/ui';
import { useTranslation } from '@/i18n';

export function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number) as [number, number, number];
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

/** Calendar date typed as YYYY-MM-DD; reports a value only when it is a real date. */
export function DateField({
  label,
  value,
  onChange,
  hint,
  error,
  testID,
}: {
  readonly label: string;
  readonly value: string | undefined;
  readonly onChange: (value: string | undefined) => void;
  readonly hint?: string;
  readonly error?: string | null;
  readonly testID?: string;
}) {
  const { t } = useTranslation();
  const [text, setText] = useState(value ?? '');
  const [lastValue, setLastValue] = useState(value);
  if (value !== lastValue) {
    setLastValue(value);
    if (value !== undefined && value !== text) setText(value);
  }
  const invalid = text !== '' && !isIsoDate(text);
  return (
    <TextField
      label={label}
      value={text}
      placeholder={t('common.dateFormatHint')}
      hint={hint}
      testID={testID}
      error={error ?? (invalid ? t('common.invalidDate') : null)}
      keyboardType="numbers-and-punctuation"
      autoCorrect={false}
      maxLength={10}
      onChangeText={(next) => {
        setText(next);
        if (next === '') onChange(undefined);
        else if (isIsoDate(next)) onChange(next);
      }}
    />
  );
}
