/**
 * Where to search: any city or country, typed. Known places are suggested as
 * the user types; a name PROPORA does not know is searched as written. Each
 * place says what can be shown there (live listings, the labelled example
 * selection, or no source yet), so nobody picks a place expecting listings
 * that do not exist.
 */
import { useState } from 'react';
import { Modal, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, Text, TextField } from '@/components/ui';
import { fold, placeLine, samePlace, suggestPlaces, type SearchPlace } from '@/features/listings/places';
import { placeCoverage, placesWithListings, type PlaceCoverage } from '@/features/listings/providers';
import type { ListingSourceKind } from '@/features/listings/types';
import { useLocale } from '@/hooks/useLocale';
import { useTranslation } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';

function CoverageTag({ coverage }: { readonly coverage: PlaceCoverage }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <Text variant="caption" weight={coverage === 'none' ? 'regular' : 'semibold'} style={{ color: coverage === 'none' ? colors.textTertiary : colors.accentText }}>
      {t(`discover.place.coverage.${coverage}`)}
    </Text>
  );
}

function PlaceRow({
  label,
  hint,
  coverage,
  current,
  onPress,
  testID,
}: {
  readonly label: string;
  readonly hint?: string;
  readonly coverage: PlaceCoverage;
  readonly current: boolean;
  onPress(): void;
  readonly testID: string;
}) {
  const { t } = useTranslation();
  const { colors, spacing } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: current }}
      accessibilityLabel={[label, t(`discover.place.coverage.${coverage}`), current ? t('discover.place.current') : ''].filter(Boolean).join(', ')}
      testID={testID}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.md,
        minHeight: 56,
        paddingVertical: spacing.sm,
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Icon name="location" size={18} color={colors.textSecondary} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="body" weight={current ? 'semibold' : 'regular'}>
          {label}
        </Text>
        {hint ? (
          <Text variant="caption" color="textTertiary">
            {hint}
          </Text>
        ) : null}
      </View>
      <CoverageTag coverage={coverage} />
      {current ? <Icon name="check" size={18} color={colors.text} /> : null}
    </Pressable>
  );
}

export function PlaceSheet({
  visible,
  current,
  mode,
  onPick,
  onClose,
}: {
  readonly visible: boolean;
  readonly current: SearchPlace;
  readonly mode: ListingSourceKind;
  onPick(place: SearchPlace): void;
  onClose(): void;
}) {
  const { t, i18n } = useTranslation();
  const locale = useLocale();
  const insets = useSafeAreaInsets();
  const { colors, radii, spacing } = useTheme();
  const lang = i18n.language === 'tr' ? 'tr' : 'en';
  const [typed, setTyped] = useState('');
  const text = typed.trim();
  const suggestions = suggestPlaces(text, lang, locale);
  const exact = suggestions.some((p) => fold(placeLine(p, lang, locale).split(',')[0] ?? '') === fold(text));
  const sourced = placesWithListings(mode);
  const pick = (place: SearchPlace) => {
    setTyped('');
    onPick(place);
  };
  const close = () => {
    setTyped('');
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={close}>
      <Pressable style={{ flex: 1, backgroundColor: colors.overlay }} onPress={close} accessibilityLabel={t('discover.place.close')} importantForAccessibility="no" />
      <View
        style={{
          maxHeight: '85%',
          backgroundColor: colors.background,
          borderTopLeftRadius: radii.xl,
          borderTopRightRadius: radii.xl,
          paddingTop: spacing.md,
          paddingHorizontal: spacing.xl - 4,
          paddingBottom: insets.bottom + spacing.lg,
          width: '100%',
          maxWidth: 760,
          alignSelf: 'center',
        }}
        testID="place-sheet"
      >
        <View style={{ alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: colors.borderStrong, marginBottom: spacing.lg }} />
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.md }}>
          <Text variant="title2" accessibilityRole="header">
            {t('discover.place.title')}
          </Text>
          <Pressable onPress={close} accessibilityRole="button" accessibilityLabel={t('discover.place.close')} hitSlop={8} testID="place-sheet-close">
            <Icon name="close" size={22} color={colors.textSecondary} />
          </Pressable>
        </View>
        <TextField
          label={t('discover.place.inputLabel')}
          value={typed}
          onChangeText={setTyped}
          placeholder={t('discover.place.placeholder')}
          autoFocus
          autoCorrect={false}
          returnKeyType="search"
          onSubmitEditing={() => {
            if (!text) return;
            pick(suggestions[0] && (exact || suggestions.length === 1) ? suggestions[0] : { city: text });
          }}
          testID="place-input"
        />
        <ScrollView style={{ marginTop: spacing.md }} keyboardShouldPersistTaps="handled">
          {text ? (
            <View testID="place-suggestions">
              {suggestions.map((p, i) => (
                <PlaceRow
                  key={`${p.city ?? ''}|${p.country ?? ''}`}
                  label={placeLine(p, lang, locale)}
                  coverage={placeCoverage(mode, p)}
                  current={samePlace(p, current)}
                  onPress={() => pick(p)}
                  testID={`place-suggestion-${i + 1}`}
                />
              ))}
              {!exact ? (
                <PlaceRow
                  label={t('discover.place.searchTyped', { text })}
                  hint={t('discover.place.typedHint')}
                  coverage={placeCoverage(mode, { city: text })}
                  current={false}
                  onPress={() => pick({ city: text })}
                  testID="place-typed"
                />
              ) : null}
            </View>
          ) : (
            <View style={{ gap: spacing.sm }}>
              <Text variant="footnote" weight="semibold" color="textSecondary" accessibilityRole="header">
                {t('discover.place.withListings')}
              </Text>
              <View testID="place-with-listings">
                {sourced.map((p, i) => (
                  <PlaceRow
                    key={`${p.city ?? ''}|${p.country ?? ''}`}
                      label={placeLine(p, lang, locale)}
                    coverage={placeCoverage(mode, p)}
                    current={samePlace(p, current)}
                    onPress={() => pick(p)}
                    testID={`place-sourced-${i + 1}`}
                  />
                ))}
              </View>
              <Text variant="footnote" color="textSecondary" style={{ marginTop: spacing.sm }} testID="place-anywhere">
                {t('discover.place.anywhere')}
              </Text>
            </View>
          )}
        </ScrollView>
      </View>
    </Modal>
  );
}
