import { useEffect } from 'react';
import { View, type DimensionValue } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { useTheme } from '@/theme/ThemeProvider';

export function Skeleton({ width = '100%', height = 16, radius }: { width?: DimensionValue; height?: number; radius?: number }) {
  const { colors, radii } = useTheme();
  const reduceMotion = useReducedMotion();
  const opacity = useSharedValue(0.55);
  useEffect(() => {
    if (reduceMotion) return;
    opacity.value = withRepeat(withTiming(1, { duration: 900, easing: Easing.inOut(Easing.quad) }), -1, true);
  }, [opacity, reduceMotion]);
  const style = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return (
    <Animated.View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[{ width, height, borderRadius: radius ?? radii.sm, backgroundColor: colors.skeleton }, style]}
    />
  );
}

/** Placeholder for a card of metrics while data loads. */
export function SkeletonCard() {
  const { spacing, colors, radii } = useTheme();
  return (
    <View
      accessibilityLabel="Loading"
      accessible
      style={{ gap: spacing.md, padding: spacing.lg, borderRadius: radii.lg, borderWidth: 1, borderColor: colors.border }}
    >
      <Skeleton width="40%" height={12} />
      <Skeleton width="70%" height={30} />
      <View style={{ flexDirection: 'row', gap: spacing.lg }}>
        <Skeleton width="30%" height={14} />
        <Skeleton width="30%" height={14} />
      </View>
    </View>
  );
}
