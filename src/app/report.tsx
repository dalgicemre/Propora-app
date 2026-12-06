/**
 * Karşılaştırma raporu: two homes from Kısa listem side by side, row by row,
 * with what each source states ("Belirtilmemiş" where it states nothing), the
 * key difference in a sentence, and where the data comes from. On the web the
 * report prints or saves as a PDF from the browser's dialog; on a phone it is
 * shared as a PDF. Only the action that works on the platform is shown.
 */
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { LoadingList } from '@/components/common/StateViews';
import { Button, EmptyState, Icon, Screen, Text } from '@/components/ui';
import type { Lang } from '@/features/discover/presentation';
import { openListingSource } from '@/features/discover/useCurrentSearch';
import { photoFit, photoSource } from '@/features/listings/photo';
import { useListing } from '@/features/listings/providers';
import { useSavedListings } from '@/features/listings/saved';
import { useListingSearchStore } from '@/features/listings/store';
import { pickPair, reportHome, type ReportHome } from '@/features/shortlist/compare';
import { exportReport, REPORT_EXPORT } from '@/features/shortlist/exportReport';
import { comparisonReportHtml } from '@/features/shortlist/reportHtml';
import { placeOf, reportDocument, reportText, type ReportRow } from '@/features/shortlist/reportText';
import { askingPriceText } from '@/features/listings/priceText';
import { useFormat } from '@/hooks/useFormat';
import { useTranslation } from '@/i18n';
import { track } from '@/lib/analytics';
import { useTheme } from '@/theme/ThemeProvider';

function HomeHeading({ home }: { readonly home: ReportHome }) {
  const { t, i18n } = useTranslation();
  const fmt = useFormat();
  const { colors, radii, spacing } = useTheme();
  return (
    <View style={{ flex: 1, gap: spacing.xs }} testID={`report-home-${home.letter}`}>
      <Text variant="footnote" weight="semibold" style={{ color: colors.accentText }}>
        {t('report.pick', { letter: home.letter })}
      </Text>
      <View style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: radii.sm, overflow: 'hidden', backgroundColor: colors.surfaceMuted, alignItems: 'center', justifyContent: 'center' }}>
        {home.photo ? (
          <Image
            source={photoSource(home.photo)}
            contentFit={photoFit(home.photo)}
            accessibilityLabel={home.photo.kind ? t(`discover.photoKind.${home.photo.kind}`) : t('discover.card.photo')}
            style={{ width: '100%', height: '100%', backgroundColor: home.photo.kind === 'floor_plan' ? colors.surface : colors.surfaceMuted }}
          />
        ) : (
          <Icon name="photo" size={22} color={colors.textTertiary} />
        )}
      </View>
      <Text variant="figureM">{askingPriceText(home, fmt, t)}</Text>
      <Text variant="subhead" weight="medium" numberOfLines={2}>
        {[placeOf(home, i18n.language === 'tr' ? 'tr' : 'en', fmt.locale), home.building].filter(Boolean).join(' · ')}
      </Text>
    </View>
  );
}

function Row({ row, homes }: { readonly row: ReportRow; readonly homes: readonly [ReportHome, ReportHome] }) {
  const { t } = useTranslation();
  const { colors, radii, spacing } = useTheme();
  const values = [row.a, row.b] as const;
  return (
    <View
      style={{ paddingVertical: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.border, gap: spacing.xs }}
      testID={`report-row-${row.key}`}
    >
      <Text variant="footnote" weight="semibold" color="textSecondary" accessibilityRole="header">
        {row.label}
      </Text>
      <View style={{ flexDirection: 'row', gap: spacing.lg }}>
        {homes.map((h, i) => (
          <View
            key={h.letter}
            style={{ flex: 1, gap: spacing.xs }}
            accessible={row.key !== 'source'}
            accessibilityLabel={`${t('report.pick', { letter: h.letter })}: ${values[i]}`}
            testID={`report-row-${row.key}-${h.letter}`}
          >
            <Text
              variant={row.key === 'price' || row.key === 'perSqm' ? 'figureS' : 'callout'}
              color={row.missing[i] ? 'textSecondary' : 'text'}
              style={row.missing[i] ? { fontStyle: 'italic' } : undefined}
            >
              {values[i]}
            </Text>
            {row.key === 'source' && h.url ? (
              <Pressable
                onPress={() => openListingSource(h.url!)}
                accessibilityRole="link"
                accessibilityLabel={`${t('report.openListing')}: ${t('report.pick', { letter: h.letter })}, ${h.sourceName}`}
                testID={`report-source-link-${h.letter}`}
                style={({ pressed }) => ({
                  alignSelf: 'flex-start',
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
                  {t('report.openListing')}
                </Text>
                <Icon name="external" size={15} color={colors.text} />
              </Pressable>
            ) : null}
          </View>
        ))}
      </View>
    </View>
  );
}

export default function ComparisonReportScreen() {
  const params = useLocalSearchParams<{ a?: string; b?: string }>();
  const { t, i18n } = useTranslation();
  const fmt = useFormat();
  const { colors, spacing } = useTheme();
  const lang: Lang = i18n.language === 'tr' ? 'tr' : 'en';
  const items = useSavedListings((s) => s.items);
  const mode = useListingSearchStore((s) => s.mode);
  const pair = pickPair(items, params.a, params.b);
  const first = useListing(pair?.[0].listingId);
  const second = useListing(pair?.[1].listingId);
  const [exporting, setExporting] = useState(false);
  const [failed, setFailed] = useState(false);

  if (!pair) {
    return (
      <Screen underHeader testID="report-screen">
        <EmptyState
          icon="compare"
          title={t('report.title')}
          body={t('report.needTwo')}
          actionLabel={t('report.back')}
          onAction={() => router.navigate('/shortlist')}
          testID="report-need-two"
        />
      </Screen>
    );
  }
  if (first.isLoading || second.isLoading) {
    return (
      <Screen underHeader testID="report-screen">
        <LoadingList />
      </Screen>
    );
  }

  const homes = [reportHome('A', pair[0], first.data), reportHome('B', pair[1], second.data)] as const;
  const text = reportText(homes, t, fmt, lang);
  const today = new Date().toISOString().slice(0, 10);

  const onExport = async () => {
    setExporting(true);
    setFailed(false);
    try {
      const html = comparisonReportHtml(reportDocument(text, t, lang, fmt.date(today)));
      await exportReport(html, t('report.title'));
      track('comparison_report_exported', { mode, via: REPORT_EXPORT });
    } catch {
      setFailed(true);
    } finally {
      setExporting(false);
    }
  };

  const footer = (
    <View style={{ gap: spacing.xs }}>
      {failed ? (
        <Text variant="footnote" color="negative" accessibilityLiveRegion="assertive" testID="report-export-failed">
          {t('report.exportFailed')}
        </Text>
      ) : null}
      <Button
        label={REPORT_EXPORT === 'print' ? t('report.print') : t('report.share')}
        icon={REPORT_EXPORT === 'print' ? 'print' : 'share'}
        accessibilityHint={REPORT_EXPORT === 'print' ? t('report.printHint') : t('report.shareHint')}
        onPress={() => void onExport()}
        loading={exporting}
        fullWidth
        testID="report-export"
      />
    </View>
  );

  return (
    <Screen underHeader footer={footer} testID="report-screen">
      <View style={{ gap: spacing.xs, marginBottom: spacing.lg }}>
        <Text variant="title1" accessibilityRole="header">
          {t('report.title')}
        </Text>
        <Text variant="footnote" color="textSecondary">
          {`${t('report.intro')} ${t('report.generatedOn', { date: fmt.date(today) })}`}
        </Text>
      </View>

      <View style={{ flexDirection: 'row', gap: spacing.lg, paddingBottom: spacing.md, borderBottomWidth: 2, borderBottomColor: colors.text }}>
        {homes.map((h) => (
          <HomeHeading key={h.letter} home={h} />
        ))}
      </View>

      {/* The key difference first, then the facts it comes from. */}
      <View style={{ marginTop: spacing.lg, marginBottom: spacing.sm, gap: spacing.xs, paddingLeft: spacing.md, borderLeftWidth: 3, borderLeftColor: colors.accentText }} testID="report-summary">
        <Text variant="footnote" weight="semibold" color="textSecondary" accessibilityRole="header">
          {t('report.summaryTitle')}
        </Text>
        <Text variant="body">{text.summary}</Text>
      </View>

      <View testID="report-table">
        {text.rows.map((row) => (
          <Row key={row.key} row={row} homes={homes} />
        ))}
      </View>


      <View style={{ marginTop: spacing.xl, gap: spacing.xs }} testID="report-notes">
        {[...text.notes, text.disclaimer].map((note) => (
          <Text key={note} variant="caption" color="textSecondary">
            {note}
          </Text>
        ))}
      </View>
    </Screen>
  );
}
