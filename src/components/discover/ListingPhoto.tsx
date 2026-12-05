/**
 * The photo at the top of a listing card: the source's first photo, labelled
 * with what it shows when the source says (floor plan, exterior, interior).
 * A floor plan is shown whole on a plain ground, never cropped. Without a
 * photo, a neutral panel says so; nothing stands in for the property.
 */
import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { View } from 'react-native';

import { Icon, Text } from '@/components/ui';
import { photoFit, photoSource } from '@/features/listings/photo';
import type { Listing } from '@/features/listings/types';
import { useTranslation } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';

/** Wide enough to show a room or a facade, short enough to keep the price above the fold. */
export const PHOTO_ASPECT = 16 / 10;

export function ListingPhoto({ listing, overlay, testID }: { readonly listing: Listing; readonly overlay?: ReactNode; readonly testID?: string }) {
  const { t } = useTranslation();
  const { colors, radii, spacing } = useTheme();
  const photo = listing.photos[0];
  const kind = photo?.kind;

  return (
    <View
      style={{ width: '100%', aspectRatio: PHOTO_ASPECT, borderRadius: radii.md, overflow: 'hidden', backgroundColor: colors.surfaceMuted }}
      testID={testID}
    >
      {photo ? (
        <Image
          source={photoSource(photo)}
          contentFit={photoFit(photo)}
          transition={150}
          accessibilityLabel={kind ? t(`discover.photoKind.${kind}`) : t('discover.card.photo')}
          style={{ width: '100%', height: '100%', backgroundColor: kind === 'floor_plan' ? colors.surface : colors.surfaceMuted }}
        />
      ) : (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.xs }} testID={testID ? `${testID}-none` : undefined}>
          <Icon name="photo" size={26} color={colors.textTertiary} />
          <Text variant="caption" color="textSecondary">
            {t('discover.card.noPhoto')}
          </Text>
        </View>
      )}
      {photo && kind ? (
        <View
          style={{
            position: 'absolute',
            left: spacing.sm,
            bottom: spacing.sm,
            paddingHorizontal: spacing.sm,
            paddingVertical: 3,
            borderRadius: radii.sm - 2,
            backgroundColor: colors.background,
          }}
          testID={testID ? `${testID}-kind` : undefined}
        >
          <Text variant="caption" weight="semibold">
            {t(`discover.photoKind.${kind}`)}
          </Text>
        </View>
      ) : null}
      {overlay}
    </View>
  );
}
