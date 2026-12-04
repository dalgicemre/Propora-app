import { Text as RNText, type TextProps as RNTextProps } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';
import { maxFontScale, typography, type TextVariant } from '@/theme/tokens';
import type { ColorTokens } from '@/theme/colors';

type ColorName = Exclude<keyof ColorTokens, 'chart'>;

export interface TextProps extends RNTextProps {
  readonly variant?: TextVariant;
  readonly color?: ColorName;
  readonly align?: 'left' | 'center' | 'right';
  readonly weight?: 'regular' | 'medium' | 'semibold';
}

const weightFamily = { regular: 'Inter_400Regular', medium: 'Inter_500Medium', semibold: 'Inter_600SemiBold' } as const;

/** Themed text. Respects Dynamic Type, with a cap on large figures so layouts stay intact. */
export function Text({ variant = 'body', color = 'text', align, weight, style, ...rest }: TextProps) {
  const { colors } = useTheme();
  return (
    <RNText
      maxFontSizeMultiplier={maxFontScale[variant] ?? 2}
      {...rest}
      style={[
        typography[variant],
        { color: colors[color] },
        align ? { textAlign: align } : null,
        weight ? { fontFamily: weightFamily[weight] } : null,
        style,
      ]}
    />
  );
}
