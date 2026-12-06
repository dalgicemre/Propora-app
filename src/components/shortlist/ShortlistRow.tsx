/**
 * One home on Kısa listem: a small photo, the price, the district and the
 * layout, the source, and three actions: pick it for the comparison report,
 * open the original listing at its source, take it off the list. The listing
 * is read again when it can be; otherwise the record kept when it was saved
 * stands in, and the row says so.
 */
import { Image } from 'expo-image';
import { Pressable, View } from 'react-native';

import { Icon, Text } from '@/components/ui';
import { layoutLabel, type Lang } from '@/features/discover/presentation';
import { photoFit, photoSource } from '@/features/listings/photo';
import { useListing } from '@/features/listings/providers';
import type { SavedListing } from '@/features/listings/saved';
import { reportHome } from '@/features/shortlist/compare';
import { placeOf } from '@/features/shortlist/reportText';
import { askingPriceText } from '@/features/listings/priceText';
import { useFormat } from '@/hooks/useFormat';
import { useTranslation } from '@/i18n';
import { D } from '@/lib/finance';
import { useTheme } from '@/theme/ThemeProvider';

export function ShortlistRow({
  item,
  picked,
  divider,
  onTogglePick,
  onOpen,
  onOpenSource,
  onRemove,
}: {
  readonly item: SavedListing;
  readonly picked: boolean;
  readonly divider: boolean;
  onTogglePick(): void;
  onOpen(): void;
  onOpenSource(url: string): void;
  onRemove(): void;
}) {
  const { t, i18n } = useTranslation();
  const fmt = useFormat();
  const { colors, radii, spacing } = useTheme();
  const lang: Lang = i18n.language === 'tr' ? 'tr' : 'en';
  const fresh = useListing(item.listingId);
  const home = reportHome('A', item, fresh.data);
  const missing = fresh.isFetched && !fresh.data;
  const price = askingPriceText(home, fmt, t);
  const area = home.areaSqm ? t('listings.area', { value: fmt.number(home.areaSqm, D(home.areaSqm).isInteger() ? 0 : 2) }) : undefined;
  const floor = home.floor === undefined ? undefined : home.totalFloors ? t('discover.card.floorOf', { floor: home.floor, total: home.totalFloors }) : t('discover.card.floor', { floor: home.floor });
  const facts = [home.bedrooms === undefined ? undefined : layoutLabel(home.bedrooms, lang), area, floor, home.building].filter(Boolean).join(' · ');
  // The district alone fits the row; the city is the same for every home of a search.
  const place = home.neighborhood ?? (placeOf(home, lang, fmt.locale) || home.title);
  const source = home.copiedOn
    ? t('discover.card.fixedCopy', { name: home.sourceName, date: fmt.date(home.copiedOn) })
    : home.kind === 'demo'
      ? t('discover.card.madeUp', { name: home.sourceName })
      : t('discover.card.live', { name: home.sourceName, date: fmt.date(home.retrievedAt.slice(0, 10)) });
  const name = [price, place].join(', ');
  const testID = `shortlist-item-${item.listingId}`;

  return (
    <View style={{ gap: spacing.md, paddingVertical: spacing.lg, borderBottomWidth: divider ? 1 : 0, borderBottomColor: colors.border }} testID={testID}>
      <View style={{ flexDirection: 'row', gap: spacing.md }}>
        <Pressable
          onPress={onOpen}
          accessibilityRole="button"
          accessibilityLabel={[price, place, facts, missing ? t('shortlist.missing') : undefined].filter(Boolean).join('. ')}
          accessibilityHint={t('discover.card.detailsHint')}
          style={({ pressed }) => ({ flex: 1, flexDirection: 'row', gap: spacing.md, opacity: pressed ? 0.9 : 1 })}
          testID={`${testID}-open`}
        >
          <View style={{ width: 96, height: 76, borderRadius: radii.sm, overflow: 'hidden', backgroundColor: colors.surfaceMuted, alignItems: 'center', justifyContent: 'center' }}>
            {home.photo ? (
              <Image
                source={photoSource(home.photo)}
                contentFit={photoFit(home.photo)}
                style={{ width: '100%', height: '100%', backgroundColor: home.photo.kind === 'floor_plan' ? colors.surface : colors.surfaceMuted }}
                accessibilityIgnoresInvertColors
              />
            ) : (
              <Icon name="photo" size={22} color={colors.textTertiary} />
            )}
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text variant="figureM" testID={`${testID}-price`}>
              {price}
            </Text>
            <Text variant="headline" numberOfLines={1}>
              {place}
            </Text>
            {facts ? (
              <Text variant="footnote" color="textSecondary" numberOfLines={2}>
                {facts}
              </Text>
            ) : null}
          </View>
        </Pressable>
        <Pressable
          onPress={onTogglePick}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: picked }}
          accessibilityLabel={t('shortlist.pickLabel', { name })}
          hitSlop={4}
          testID={`${testID}-pick`}
          style={({ pressed }) => ({
            alignSelf: 'flex-start',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 2,
            minWidth: 64,
            minHeight: 52,
            paddingHorizontal: spacing.xs,
            borderRadius: radii.sm,
            backgroundColor: pressed ? colors.surfaceMuted : 'transparent',
          })}
        >
          <Icon name={picked ? 'checkBox' : 'checkBoxEmpty'} size={24} color={picked ? colors.primary : colors.textSecondary} />
          <Text variant="caption" weight={picked ? 'semibold' : 'regular'} color={picked ? 'text' : 'textSecondary'}>
            {t('shortlist.pick')}
          </Text>
        </Pressable>
      </View>

      <Text variant="caption" color="textSecondary" testID={`${testID}-source`}>
        {missing ? `${source} · ${t('shortlist.missing')}` : source}
      </Text>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        {home.url ? (
          <Pressable
            onPress={() => onOpenSource(home.url!)}
            accessibilityRole="link"
            accessibilityLabel={`${t('discover.card.openSource')}: ${name}`}
            accessibilityHint={t('discover.card.openSourceHint', { name: home.sourceName })}
            testID={`${testID}-source-link`}
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
              minHeight: 44,
              paddingHorizontal: spacing.md,
              borderRadius: radii.sm,
              borderWidth: 1,
              borderColor: colors.outline,
              backgroundColor: pressed ? colors.surfaceMuted : 'transparent',
            })}
          >
            <Text variant="subhead" weight="semibold">
              {t('discover.card.openSource')}
            </Text>
            <Icon name="external" size={15} color={colors.text} />
          </Pressable>
        ) : null}
        <Pressable
          onPress={onRemove}
          accessibilityRole="button"
          accessibilityLabel={`${t('shortlist.remove')}: ${name}`}
          testID={`${testID}-remove`}
          style={({ pressed }) => ({
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
            minHeight: 44,
            paddingHorizontal: spacing.md,
            borderRadius: radii.sm,
            backgroundColor: pressed ? colors.surfaceMuted : 'transparent',
          })}
        >
          <Icon name="close" size={16} color={colors.textSecondary} />
          <Text variant="subhead" color="textSecondary">
            {t('shortlist.remove')}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}
