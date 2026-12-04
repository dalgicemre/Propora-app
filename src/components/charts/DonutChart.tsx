import { View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { Text } from '@/components/ui/Text';
import { useTheme } from '@/theme/ThemeProvider';

export interface Slice {
  readonly key: string;
  readonly label: string;
  /** Share of the whole, 0–1. */
  readonly share: number;
  readonly valueLabel: string;
}

const MAX_SLICES = 5;

/** Fold everything past the first five slices into "Other" (no generated hues). */
export function foldSlices(slices: readonly Slice[], otherLabel: string, formatShareTotal: (share: number) => string): Slice[] {
  if (slices.length <= MAX_SLICES + 1) return [...slices];
  const head = slices.slice(0, MAX_SLICES);
  const rest = slices.slice(MAX_SLICES);
  const share = rest.reduce((a, s) => a + s.share, 0);
  return [...head, { key: '__other', label: otherLabel, share, valueLabel: formatShareTotal(share) }];
}

function arc(cx: number, cy: number, r: number, start: number, end: number): string {
  const a0 = (start - 0.25) * Math.PI * 2;
  const a1 = (end - 0.25) * Math.PI * 2;
  const large = end - start > 0.5 ? 1 : 0;
  return `M${cx + r * Math.cos(a0)},${cy + r * Math.sin(a0)} A${r},${r} 0 ${large} 1 ${cx + r * Math.cos(a1)},${cy + r * Math.sin(a1)}`;
}

/** Allocation donut with a legend that names every slice and its value (identity never by color alone). */
export function DonutChart({ slices, size = 132, accessibilityLabel }: { slices: readonly Slice[]; size?: number; accessibilityLabel: string }) {
  const { colors, spacing } = useTheme();
  const stroke = 14;
  const r = (size - stroke) / 2;
  const c = size / 2;
  const gap = slices.length > 1 ? 0.006 : 0;
  // Where each slice starts, as a share of the circle.
  const offsets = slices.map((_, i) => slices.slice(0, i).reduce((acc, x) => acc + x.share, 0));

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel}
      style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xl }}
    >
      <Svg width={size} height={size}>
        <Circle cx={c} cy={c} r={r} stroke={colors.surfaceMuted} strokeWidth={stroke} fill="none" />
        {slices.map((s, i) => {
          const begin = offsets[i] ?? 0;
          const start = begin + gap / 2;
          const end = Math.max(start, begin + s.share - gap / 2);
          if (s.share >= 0.9999) {
            return <Circle key={s.key} cx={c} cy={c} r={r} stroke={colors.chart[i]} strokeWidth={stroke} fill="none" />;
          }
          return <Path key={s.key} d={arc(c, c, r, start, end)} stroke={colors.chart[i]} strokeWidth={stroke} fill="none" strokeLinecap="butt" />;
        })}
      </Svg>
      <View style={{ flex: 1, gap: spacing.sm }}>
        {slices.map((s, i) => (
          <View key={s.key} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: colors.chart[i] }} />
            <Text variant="footnote" style={{ flex: 1 }} numberOfLines={1}>
              {s.label}
            </Text>
            <Text variant="footnote" color="textSecondary" style={{ fontVariant: ['tabular-nums'] }}>
              {s.valueLabel}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}
