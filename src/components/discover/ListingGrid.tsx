/**
 * Listing cards in a column on a phone, and two side by side on a tablet or
 * desktop, so photos stay large without a single card filling a wide screen.
 */
import { Children, type PropsWithChildren } from 'react';
import { useWindowDimensions, View } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';

/** Window width from which two cards sit side by side (each still about as wide as on a phone). */
export const TWO_COLUMNS_FROM = 720;

export function ListingGrid({ children, testID }: PropsWithChildren<{ readonly testID?: string }>) {
  const { width } = useWindowDimensions();
  const { spacing } = useTheme();
  if (width < TWO_COLUMNS_FROM) {
    return (
      <View style={{ gap: spacing.xxl }} testID={testID}>
        {children}
      </View>
    );
  }
  const half = spacing.lg / 2;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -half, rowGap: spacing.xxl }} testID={testID}>
      {Children.map(children, (child) => (child ? <View style={{ width: '50%', paddingHorizontal: half }}>{child}</View> : null))}
    </View>
  );
}
