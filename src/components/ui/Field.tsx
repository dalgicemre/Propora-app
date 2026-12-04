import { useState, type ReactNode } from 'react';
import { Platform, TextInput, View, type KeyboardTypeOptions, type TextInputProps } from 'react-native';

import { useLocale } from '@/hooks/useLocale';
import { amountToInput, fractionToPercentInput, parseLocaleNumber, percentInputToFraction } from '@/lib/format';
import { useTheme } from '@/theme/ThemeProvider';
import { fontFamilies } from '@/theme/tokens';

import { Text } from './Text';

interface BaseFieldProps {
  readonly label: string;
  readonly hint?: string;
  readonly error?: string | null;
  readonly prefix?: string;
  readonly suffix?: string;
  /** Element rendered to the right of the label, e.g. a provenance selector. */
  readonly accessory?: ReactNode;
  readonly testID?: string;
}

export interface TextFieldProps extends BaseFieldProps, Omit<TextInputProps, 'style'> {}

export function TextField({ label, hint, error, prefix, suffix, accessory, testID, ...input }: TextFieldProps) {
  const { colors, radii, spacing } = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: spacing.xs }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm }}>
        <Text variant="subhead" color="textSecondary" style={{ flexShrink: 1 }}>
          {label}
        </Text>
        {accessory}
      </View>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          minHeight: 48,
          borderRadius: radii.md,
          borderWidth: 1,
          borderColor: error ? colors.negative : focused ? colors.accent : colors.border,
          backgroundColor: colors.surface,
          paddingHorizontal: spacing.md,
          gap: spacing.sm,
        }}
      >
        {prefix ? (
          <Text variant="callout" color="textTertiary">
            {prefix}
          </Text>
        ) : null}
        <TextInput
          {...input}
          testID={testID}
          accessibilityLabel={label}
          accessibilityHint={hint}
          placeholderTextColor={colors.textTertiary}
          selectionColor={colors.accent}
          onFocus={(e) => {
            setFocused(true);
            input.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            input.onBlur?.(e);
          }}
          style={{
            flex: 1,
            color: colors.text,
            fontFamily: fontFamilies.medium,
            fontSize: 16,
            paddingVertical: spacing.md,
            fontVariant: ['tabular-nums'],
            // The rounded container shows focus with its accent border; drop the
            // browser's rectangular outline on web so there is one clear indicator.
            ...(Platform.OS === 'web' ? { outlineStyle: 'solid' as const, outlineWidth: 0 } : null),
          }}
        />
        {suffix ? (
          <Text variant="callout" color="textTertiary">
            {suffix}
          </Text>
        ) : null}
      </View>
      {error ? (
        <Text variant="caption" color="negative" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : hint ? (
        <Text variant="caption" color="textTertiary">
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

export interface NumberFieldProps extends BaseFieldProps {
  /** Decimal string in canonical form ("1234.5"), or undefined when empty. */
  readonly value: string | undefined;
  readonly onChange: (value: string | undefined) => void;
  /** 'percent' shows "6.5" for the stored fraction "0.065". */
  readonly mode?: 'amount' | 'percent' | 'integer';
  readonly placeholder?: string;
}

/**
 * Locale-aware numeric input. Users type with their own separators
 * ("250.000" in Türkiye); the stored value is always a canonical decimal string.
 */
export function NumberField({ value, onChange, mode = 'amount', placeholder, ...base }: NumberFieldProps) {
  const locale = useLocale();
  const toText = (v: string | undefined) => (mode === 'percent' ? fractionToPercentInput(v, locale, 4) : amountToInput(v, locale));
  const [text, setText] = useState(() => toText(value));
  const [invalid, setInvalid] = useState(false);

  // Keep the text in sync when the value changes from outside (e.g. a template
  // was applied), without rewriting what the user is typing.
  const [lastValue, setLastValue] = useState(value);
  if (value !== lastValue) {
    setLastValue(value);
    const parsed = mode === 'percent' ? percentInputToFraction(text, locale) : parseLocaleNumber(text, locale);
    if ((parsed ?? undefined) !== value) setText(toText(value));
  }

  const keyboardType: KeyboardTypeOptions = mode === 'integer' ? 'number-pad' : 'decimal-pad';
  return (
    <TextField
      {...base}
      value={text}
      placeholder={placeholder}
      keyboardType={keyboardType}
      inputMode={mode === 'integer' ? 'numeric' : 'decimal'}
      suffix={base.suffix ?? (mode === 'percent' ? '%' : undefined)}
      error={base.error ?? (invalid ? ' ' : null)}
      onChangeText={(next) => {
        setText(next);
        if (next.trim() === '') {
          setInvalid(false);
          onChange(undefined);
          return;
        }
        const parsed = mode === 'percent' ? percentInputToFraction(next, locale) : parseLocaleNumber(next, locale);
        const valid = parsed !== null && (mode !== 'integer' || /^-?\d+$/.test(parsed));
        setInvalid(!valid);
        if (valid) onChange(parsed);
      }}
    />
  );
}
