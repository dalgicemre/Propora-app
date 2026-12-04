import { useMemo, useState } from 'react';
import { View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, Defs, Line, LinearGradient, Path, Stop } from 'react-native-svg';

import { Text } from '@/components/ui/Text';
import { useTheme } from '@/theme/ThemeProvider';

export interface LinePoint {
  readonly label: string;
  readonly value: number;
}

export interface LineChartProps {
  readonly data: readonly LinePoint[];
  readonly height?: number;
  readonly formatValue: (value: number) => string;
  /** Read by screen readers instead of the drawing. */
  readonly accessibilityLabel: string;
  readonly color?: string;
}

/**
 * Single-series area line. 2px line, soft fill, no gridlines; touch and drag
 * to read any point (the mobile equivalent of a hover crosshair).
 */
export function LineChart({ data, height = 140, formatValue, accessibilityLabel, color }: LineChartProps) {
  const { colors, spacing } = useTheme();
  const [width, setWidth] = useState(0);
  const [active, setActive] = useState<number | null>(null);
  const stroke = color ?? colors.chart[0]!;
  const pad = 6;

  const geometry = useMemo(() => {
    if (width === 0 || data.length === 0) return null;
    const values = data.map((d) => d.value);
    let lo = Math.min(...values);
    let hi = Math.max(...values);
    if (lo === hi) {
      lo -= Math.abs(lo) * 0.05 || 1;
      hi += Math.abs(hi) * 0.05 || 1;
    }
    const x = (i: number) => (data.length === 1 ? width / 2 : pad + (i / (data.length - 1)) * (width - pad * 2));
    const y = (v: number) => pad + (1 - (v - lo) / (hi - lo)) * (height - pad * 2);
    const points = data.map((d, i) => [x(i), y(d.value)] as const);
    const line = points.map(([px, py], i) => `${i === 0 ? 'M' : 'L'}${px.toFixed(1)},${py.toFixed(1)}`).join(' ');
    const area = `${line} L${points.at(-1)![0].toFixed(1)},${height} L${points[0]![0].toFixed(1)},${height} Z`;
    return { points, line, area };
  }, [data, width, height]);

  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);
  const pick = (locationX: number) => {
    if (!geometry) return;
    let best = 0;
    geometry.points.forEach(([px], i) => {
      if (Math.abs(px - locationX) < Math.abs(geometry.points[best]![0] - locationX)) best = i;
    });
    setActive(best);
  };

  const shown = active ?? data.length - 1;
  const current = data[shown];

  return (
    <View accessible accessibilityRole="image" accessibilityLabel={accessibilityLabel} style={{ gap: spacing.sm }}>
      {current ? (
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text variant="caption" color="textSecondary">
            {current.label}
          </Text>
          <Text variant="figureS">{formatValue(current.value)}</Text>
        </View>
      ) : null}
      <View
        onLayout={onLayout}
        style={{ height }}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderGrant={(e) => pick(e.nativeEvent.locationX)}
        onResponderMove={(e) => pick(e.nativeEvent.locationX)}
        onResponderRelease={() => setActive(null)}
        onResponderTerminate={() => setActive(null)}
      >
        {geometry ? (
          <Svg width={width} height={height}>
            <Defs>
              <LinearGradient id="area" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={stroke} stopOpacity={0.22} />
                <Stop offset="1" stopColor={stroke} stopOpacity={0} />
              </LinearGradient>
            </Defs>
            <Path d={geometry.area} fill="url(#area)" />
            <Path d={geometry.line} stroke={stroke} strokeWidth={2} fill="none" strokeLinejoin="round" strokeLinecap="round" />
            {active !== null ? (
              <Line
                x1={geometry.points[active]![0]}
                x2={geometry.points[active]![0]}
                y1={0}
                y2={height}
                stroke={colors.borderStrong}
                strokeWidth={1}
              />
            ) : null}
            <Circle
              cx={geometry.points[shown]![0]}
              cy={geometry.points[shown]![1]}
              r={4.5}
              fill={stroke}
              stroke={colors.surface}
              strokeWidth={2}
            />
          </Svg>
        ) : null}
      </View>
    </View>
  );
}
