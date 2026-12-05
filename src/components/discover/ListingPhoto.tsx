/**
 * The photo at the top of a listing card: the source's first photo when the
 * source allows photos, otherwise a drawing of the building made from what
 * the listing states (number of floors, the flat's floor). The drawing is
 * labelled, so it is never mistaken for a photo of the property.
 */
import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import Svg, { Rect } from 'react-native-svg';

import { Text } from '@/components/ui';
import type { Listing } from '@/features/listings/types';
import { useTranslation } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';

/** Wide enough to show a room or a facade, short enough to keep the price above the fold. */
export const PHOTO_ASPECT = 16 / 10;

export function ListingPhoto({ listing, overlay }: { readonly listing: Listing; readonly overlay?: ReactNode }) {
  const { t } = useTranslation();
  const { colors, radii, spacing } = useTheme();
  const photo = listing.photos[0];
  const demo = listing.source.kind === 'demo';

  return (
    <View
      style={{ width: '100%', aspectRatio: PHOTO_ASPECT, borderRadius: radii.lg, overflow: 'hidden', backgroundColor: colors.surfaceMuted }}
    >
      {photo ? (
        <Image
          source={{ uri: photo.uri }}
          contentFit="cover"
          transition={180}
          accessibilityLabel={listing.title}
          style={{ width: '100%', height: '100%' }}
        />
      ) : (
        <>
          <BuildingDrawing listing={listing} />
          <View
            style={{
              position: 'absolute',
              left: spacing.md,
              bottom: spacing.md,
              paddingHorizontal: spacing.sm,
              paddingVertical: 3,
              borderRadius: radii.sm,
              backgroundColor: colors.background,
            }}
          >
            <Text variant="caption" color="textSecondary">
              {demo ? t('discover.card.samplePhoto') : t('discover.card.noPhoto')}
            </Text>
          </View>
        </>
      )}
      {overlay}
    </View>
  );
}

/** A small deterministic number from the listing id, so neighbouring cards do not look identical. */
function seedOf(id: string): number {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h;
}

/**
 * The building as the listing describes it: one row of windows per stated
 * floor, the flat's floor in the accent colour. Without a floor count, a
 * plain five-storey block with nothing marked.
 */
function BuildingDrawing({ listing }: { readonly listing: Listing }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const seed = seedOf(listing.id);
  const W = 320;
  const H = 200;
  const ground = 172;
  const stated = listing.totalFloors;
  const floors = Math.min(Math.max(stated ?? 5, 2), 16);
  const floorH = Math.min(18, (ground - 34) / floors);
  const width = 112 + (seed % 5) * 12;
  const x = (W - width) / 2 + ((seed >> 3) % 3) * 14 - 14;
  const top = ground - floors * floorH;
  const cols = width > 150 ? 6 : 5;
  const gap = 8;
  const winW = (width - gap * (cols + 1)) / cols;
  const winH = Math.max(floorH - 8, 4);
  const flatFloor = stated && listing.floor !== undefined && listing.floor >= 1 && listing.floor <= floors ? listing.floor : undefined;
  const leftH = 46 + (seed % 4) * 12;
  const rightH = 58 + ((seed >> 2) % 4) * 10;

  return (
    <Svg
      width="100%"
      height="100%"
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="xMidYMax slice"
      accessibilityLabel={flatFloor && stated ? t('discover.card.floorPlanHint', { total: stated, floor: flatFloor }) : undefined}
    >
      <Rect x={0} y={0} width={W} height={H} fill={colors.surfaceMuted} />
      {/* Neighbouring blocks, lower and lighter */}
      <Rect x={x - 70} y={ground - leftH} width={58} height={leftH} fill={colors.border} />
      <Rect x={x + width + 12} y={ground - rightH} width={66} height={rightH} fill={colors.border} />
      {/* The building */}
      <Rect x={x} y={top - 6} width={width} height={floors * floorH + 6} fill={colors.borderStrong} />
      {Array.from({ length: floors }, (_, row) => {
        const floorNumber = floors - row;
        const lit = floorNumber === flatFloor;
        return Array.from({ length: cols }, (__, col) => (
          <Rect
            key={`${row}-${col}`}
            x={x + gap + col * (winW + gap)}
            y={top + row * floorH + (floorH - winH) / 2}
            width={winW}
            height={winH}
            rx={1}
            fill={lit ? colors.accent : colors.surfaceMuted}
            opacity={lit ? 1 : 0.75}
          />
        ));
      })}
      <Rect x={0} y={ground} width={W} height={H - ground} fill={colors.border} />
    </Svg>
  );
}
