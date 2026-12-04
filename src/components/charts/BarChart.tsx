import { useState } from 'react';
import { Pressable, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Line, Path } from 'react-native-svg';

import { Text } from '@/components/ui/Text';
import { useTheme } from '@/theme/ThemeProvider';

export interface Bar {
  readonly label: string;
  readonly value: number;
}

export interface BarChartProps {
  readonly data: readonly Bar[];
  readonly height?: number;
  readonly formatValue: (value: number) => string;
  readonly accessibilityLabel: string;
}

/** Rounded top-corner path for a bar anchored at the baseline (4px data-end radius). */
function barPath(x: number, w: number, y0: number, y1: number): string {
  const top = Math.min(y0, y1);
  const bottom = Math.max(y0, y1);
  const h = bottom - top;
  const r = Math.min(4, w / 2, h);
  if (y1 <= y0) {
    // positive bar: round the top
    return `M${x},${bottom} L${x},${top + r} Q${x},${top} ${x + r},${top} L${x + w - r},${top} Q${x + w},${top} ${x + w},${top + r} L${x + w},${bottom} Z`;
  }
  // negative bar: round the bottom
  return `M${x},${top} L${x + w},${top} L${x + w},${bottom - r} Q${x + w},${bottom} ${x + w - r},${bottom} L${x + r},${bottom} Q${x},${bottom} ${x},${bottom - r} Z`;
}

/**
 * Diverging bars around zero for annual cash flows: positive in the positive
 * status color, negative in the negative one, always with a signed value
 * label on the selected bar so color never carries meaning alone.
 */
export function BarChart({ data, height = 150, formatValue, accessibilityLabel }: BarChartProps) {
  const { colors, spacing } = useTheme();
  const [width, setWidth] = useState(0);
  const [active, setActive] = useState(data.length - 1);
  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);

  const values = data.map((d) => d.value);
  const hi = Math.max(0, ...values);
  const lo = Math.min(0, ...values);
  const span = hi - lo || 1;
  const y = (v: number) => ((hi - v) / span) * (height - 4) + 2;
  const gap = 2;
  const barW = data.length > 0 ? Math.max(2, (width - gap * (data.length - 1)) / data.length) : 0;
  const current = data[Math.min(active, data.length - 1)];

  return (
    <View accessible accessibilityRole="image" accessibilityLabel={accessibilityLabel} style={{ gap: spacing.sm }}>
      {current ? (
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text variant="caption" color="textSecondary">
            {current.label}
          </Text>
          <Text variant="figureS" color={current.value < 0 ? 'negative' : 'positive'}>
            {formatValue(current.value)}
          </Text>
        </View>
      ) : null}
      <View onLayout={onLayout} style={{ height }}>
        {width > 0 ? (
          <>
            <Svg width={width} height={height} style={{ position: 'absolute' }}>
              {data.map((d, i) => (
                <Path
                  key={d.label}
                  d={barPath(i * (barW + gap), barW, y(0), y(d.value))}
                  fill={d.value < 0 ? colors.negative : colors.positive}
                  opacity={i === active ? 1 : 0.55}
                />
              ))}
              <Line x1={0} x2={width} y1={y(0)} y2={y(0)} stroke={colors.borderStrong} strokeWidth={1} />
            </Svg>
            <View style={{ flexDirection: 'row', height, gap }}>
              {data.map((d, i) => (
                <Pressable
                  key={d.label}
                  style={{ width: barW, height }}
                  onPress={() => setActive(i)}
                  accessibilityRole="button"
                  accessibilityLabel={`${d.label}: ${formatValue(d.value)}`}
                />
              ))}
            </View>
          </>
        ) : null}
      </View>
      {data.length > 0 ? (
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text variant="caption" color="textTertiary">
            {data[0]!.label}
          </Text>
          <Text variant="caption" color="textTertiary">
            {data.at(-1)!.label}
          </Text>
        </View>
      ) : null}
    </View>
  );
}
