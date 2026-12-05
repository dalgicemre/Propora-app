/**
 * Changes one search preference from its chip: a price range, the layout,
 * the purpose, parking, the property type or the order. "Apply" updates the
 * same list on Discover; "Remove" drops the preference.
 */
import { useState, type ReactNode } from 'react';
import { Modal, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, ChipGroup, Icon, NumberField, Text } from '@/components/ui';
import { layoutLabel, type Lang, type PreferenceField } from '@/features/discover/presentation';
import { BEDROOM_OPTIONS, LISTING_SORTS, type BedroomOption, type ListingFilters } from '@/features/listings/types';
import { useTranslation } from '@/i18n';
import { D } from '@/lib/finance';
import { useTheme } from '@/theme/ThemeProvider';

const PROPERTY_TYPES = ['apartment', 'house', 'villa', 'office', 'commercial', 'retail', 'land'] as const;

/** The preferences with one field cleared, as if it had never been set. */
export function withoutPreference(f: ListingFilters, field: PreferenceField): ListingFilters {
  switch (field) {
    case 'propertyType':
      return { ...f, propertyType: undefined };
    case 'price':
      return { ...f, minPrice: undefined, maxPrice: undefined };
    case 'bedrooms':
      return { ...f, bedrooms: [], roomRequest: undefined };
    case 'purpose':
      return { ...f, purpose: undefined };
    case 'parking':
      return { ...f, parking: 'any' };
    case 'sort':
      return { ...f, sort: 'price_asc' };
  }
}

interface Option<T extends string> {
  readonly value: T;
  readonly label: string;
}

function OptionList<T extends string>({ options, value, onChange }: { readonly options: readonly Option<T>[]; readonly value: T | undefined; onChange(v: T): void }) {
  const { colors, spacing } = useTheme();
  return (
    <View accessibilityRole="radiogroup">
      {options.map((o, i) => {
        const selected = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected }}
            testID={`preference-option-${o.value}`}
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              gap: spacing.md,
              minHeight: 50,
              borderBottomWidth: i < options.length - 1 ? 1 : 0,
              borderBottomColor: colors.border,
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <Text variant="body" style={{ flex: 1 }}>
              {o.label}
            </Text>
            <Icon name={selected ? 'checkCircle' : 'circle'} size={20} color={selected ? colors.text : colors.borderStrong} />
          </Pressable>
        );
      })}
    </View>
  );
}

export function PreferenceSheet({
  field,
  criteria,
  onApply,
  onClose,
}: {
  readonly field: PreferenceField | undefined;
  readonly criteria: ListingFilters;
  onApply(next: ListingFilters): void;
  onClose(): void;
}) {
  const insets = useSafeAreaInsets();
  const { colors, radii, spacing } = useTheme();
  return (
    <Modal visible={!!field} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: colors.overlay }} onPress={onClose} accessibilityLabel="close" importantForAccessibility="no" />
      <View
        style={{
          maxHeight: '80%',
          backgroundColor: colors.background,
          borderTopLeftRadius: radii.xl,
          borderTopRightRadius: radii.xl,
          paddingTop: spacing.md,
          paddingHorizontal: spacing.xl - 4,
          paddingBottom: insets.bottom + spacing.lg,
        }}
        testID="preference-sheet"
      >
        <View style={{ alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: colors.borderStrong, marginBottom: spacing.lg }} />
        {field ? <Editor key={field} field={field} criteria={criteria} onApply={onApply} onClose={onClose} /> : null}
      </View>
    </Modal>
  );
}

function Editor({
  field,
  criteria,
  onApply,
  onClose,
}: {
  readonly field: PreferenceField;
  readonly criteria: ListingFilters;
  onApply(next: ListingFilters): void;
  onClose(): void;
}) {
  const { t, i18n } = useTranslation();
  const { spacing } = useTheme();
  const lang: Lang = i18n.language === 'tr' ? 'tr' : 'en';
  const [draft, setDraft] = useState<ListingFilters>(criteria);
  const set = (patch: Partial<ListingFilters>) => setDraft((d) => ({ ...d, ...patch }));

  const priceInvalid = field === 'price' && !!draft.minPrice && !!draft.maxPrice && D(draft.maxPrice).lessThanOrEqualTo(draft.minPrice);
  const isSet = JSON.stringify(withoutPreference(criteria, field)) !== JSON.stringify(criteria);

  let body: ReactNode;
  switch (field) {
    case 'price':
      body = (
        <View style={{ gap: spacing.md }}>
          <NumberField label={t('discover.edit.minPrice')} value={draft.minPrice} onChange={(minPrice) => set({ minPrice })} suffix={draft.currency} testID="preference-min" />
          <NumberField
            label={t('discover.edit.maxPrice')}
            value={draft.maxPrice}
            onChange={(maxPrice) => set({ maxPrice })}
            suffix={draft.currency}
            error={priceInvalid ? t('discover.edit.priceInvalid') : null}
            testID="preference-max"
          />
        </View>
      );
      break;
    case 'bedrooms':
      body = (
        <View style={{ gap: spacing.md }}>
          <ChipGroup<BedroomOption>
            options={BEDROOM_OPTIONS.map((b) => ({
              value: b,
              label: b === '4+' ? (lang === 'tr' ? '4+1 ve üzeri' : '4+ bedrooms') : layoutLabel(Number(b), lang),
            }))}
            selected={draft.bedrooms}
            onChange={(bedrooms) => set({ bedrooms: BEDROOM_OPTIONS.filter((b) => bedrooms.includes(b)), roomRequest: undefined })}
          />
          {lang === 'tr' ? (
            <Text variant="caption" color="textSecondary">
              {t('discover.edit.bedroomsHint')}
            </Text>
          ) : null}
        </View>
      );
      break;
    case 'purpose':
      body = (
        <OptionList
          value={draft.purpose}
          onChange={(purpose) => set({ purpose })}
          options={[
            { value: 'rental', label: t('discover.edit.purposeRental') },
            { value: 'own_use', label: t('discover.edit.purposeOwnUse') },
          ]}
        />
      );
      break;
    case 'parking':
      body = (
        <OptionList
          value={draft.parking}
          onChange={(parking) => set({ parking })}
          options={[
            { value: 'any', label: t('discover.edit.parkingAny') },
            { value: 'preferred', label: t('discover.edit.parkingPreferred') },
            { value: 'required', label: t('discover.edit.parkingRequired') },
          ]}
        />
      );
      break;
    case 'propertyType':
      body = (
        <OptionList
          value={draft.propertyType}
          onChange={(propertyType) => set({ propertyType })}
          options={PROPERTY_TYPES.map((p) => ({ value: p, label: t(`propertyType.${p}`) }))}
        />
      );
      break;
    case 'sort':
      body = (
        <OptionList value={draft.sort} onChange={(sort) => set({ sort })} options={LISTING_SORTS.map((s) => ({ value: s, label: t(`listings.sortOption.${s}`) }))} />
      );
      break;
  }

  return (
    <View style={{ gap: spacing.lg }}>
      <Text variant="title2" accessibilityRole="header">
        {t(`discover.edit.title.${field}`)}
      </Text>
      <ScrollView keyboardShouldPersistTaps="handled" style={{ flexGrow: 0 }}>
        {body}
      </ScrollView>
      <View style={{ gap: spacing.sm }}>
        <Button label={t('discover.edit.apply')} fullWidth disabled={priceInvalid} onPress={() => onApply(draft)} testID="preference-apply" />
        {isSet ? (
          <Button label={t('discover.edit.remove')} variant="ghost" fullWidth onPress={() => onApply(withoutPreference(criteria, field))} testID="preference-remove" />
        ) : (
          <Button label={t('discover.edit.cancel')} variant="ghost" fullWidth onPress={onClose} />
        )}
      </View>
    </View>
  );
}
