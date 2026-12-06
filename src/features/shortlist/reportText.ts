/**
 * The comparison report's words: the same rows, summary and notes on the
 * screen and in the printed or shared PDF, so the two never disagree.
 */
import type { TFunction } from 'i18next';

import { layoutLabel, type Lang } from '@/features/discover/presentation';
import { placeName } from '@/features/listings/places';
import { askingPrice } from '@/features/listings/types';
import type { Formatters } from '@/hooks/useFormat';
import { D } from '@/lib/finance';

import { pricePerSqm, summarize, type OtherDifference, type ReportHome } from './compare';
import type { ReportColumn, ReportDocument } from './reportHtml';

export const REPORT_ROWS = ['price', 'perSqm', 'area', 'rooms', 'floor', 'parking', 'commission', 'source'] as const;
export type ReportRowKey = (typeof REPORT_ROWS)[number];

export interface ReportRow {
  readonly key: ReportRowKey;
  readonly label: string;
  readonly a: string;
  readonly b: string;
  /** True when a value is "not stated". */
  readonly missing: readonly [boolean, boolean];
}

export interface ReportText {
  readonly columns: readonly [ReportColumn, ReportColumn];
  readonly rows: readonly ReportRow[];
  readonly summary: string;
  readonly notes: readonly string[];
  readonly disclaimer: string;
}

/** An area as the source states it: "58,16 m²", "60 m²". */
function areaText(value: string, t: TFunction, fmt: Formatters): string {
  return t('listings.area', { value: fmt.number(value, D(value).isInteger() ? 0 : 2) });
}

function floorText(floor: number, total: number | undefined, t: TFunction): string {
  return total ? t('report.floorOfValue', { floor, total }) : t('report.floorValue', { floor });
}

function joinList(items: readonly string[], t: TFunction): string {
  if (items.length < 2) return items.join('');
  return `${items.slice(0, -1).join(', ')}${t('report.summary.and')}${items[items.length - 1]}`;
}

function otherText(d: OtherDifference, t: TFunction, lang: Lang): string {
  switch (d.field) {
    case 'floor':
      return t('report.summary.floor', { a: floorText(d.a, undefined, t), b: floorText(d.b, undefined, t) });
    case 'rooms':
      return t('report.summary.rooms', { a: layoutLabel(d.a, lang), b: layoutLabel(d.b, lang) });
    case 'parking':
      return t('report.summary.parking', { a: t(`report.parking.${d.a}`), b: t(`report.parking.${d.b}`) });
    case 'commission':
      return t('report.summary.commission', { a: t(`report.commission.${d.a}`), b: t(`report.commission.${d.b}`) });
  }
}

/** "Lozenets, Sofya": the neighbourhood and the place, as the source states them. */
export function placeOf(h: ReportHome, lang: Lang, locale: string): string {
  const place = h.city || h.country ? placeName({ city: h.city, country: h.country }, lang, locale) : undefined;
  return [h.neighborhood, place].filter(Boolean).join(', ');
}

/** The summary in words: price and area first, then the other stated facts that differ. */
export function summaryText(a: ReportHome, b: ReportHome, t: TFunction, fmt: Formatters, lang: Lang): string {
  const s = summarize(a, b);
  const parts: string[] = [];
  if (s.otherCurrency) parts.push(t('report.summary.otherCurrency'));
  if (s.price?.same && s.area?.same) parts.push(t('report.summary.sameBoth'));
  else {
    if (s.price?.same) parts.push(t('report.summary.samePrice'));
    else if (s.price) parts.push(t('report.summary.cheaper', { letter: s.price.cheaper, amount: fmt.money(s.price.difference, s.price.currency, { wholeUnits: true }) }));
    if (s.area?.same) parts.push(t('report.summary.sameArea'));
    else if (s.area) parts.push(t('report.summary.larger', { letter: s.area.larger, sqm: fmt.number(s.area.difference, D(s.area.difference).isInteger() ? 0 : 2) }));
  }
  parts.push(s.others.length ? t('report.summary.others', { list: joinList(s.others.map((d) => otherText(d, t, lang)), t) }) : t('report.summary.noOthers'));
  return parts.join(' ');
}

function dataNote(h: ReportHome, t: TFunction, fmt: Formatters): string {
  if (h.copiedOn) return t('report.dataFixed', { date: fmt.date(h.copiedOn) });
  if (h.kind === 'demo') return t('report.dataMadeUp');
  return t('report.dataLive', { date: fmt.date(h.retrievedAt.slice(0, 10)) });
}

export function reportText(homes: readonly [ReportHome, ReportHome], t: TFunction, fmt: Formatters, lang: Lang): ReportText {
  const notStated = t('report.notStated');
  const money = (v: string, currency: string) => fmt.money(v, currency, { wholeUnits: true });
  const cell = (key: ReportRowKey, h: ReportHome): string | undefined => {
    switch (key) {
      case 'price': {
        const asking = askingPrice(h);
        return asking ? money(asking.amount, asking.currency) : undefined;
      }
      case 'perSqm': {
        const v = pricePerSqm(h);
        return v && h.currency ? money(v, h.currency) : undefined;
      }
      case 'area':
        return h.areaSqm ? areaText(h.areaSqm, t, fmt) : undefined;
      case 'rooms':
        return h.bedrooms === undefined ? undefined : layoutLabel(h.bedrooms, lang);
      case 'floor':
        return h.floor === undefined ? undefined : floorText(h.floor, h.totalFloors, t);
      case 'parking':
        return h.parking && h.parking !== 'not_stated' ? t(`report.parking.${h.parking}`) : undefined;
      case 'commission':
        return h.buyerCommission ? t(`report.commission.${h.buyerCommission}`) : undefined;
      case 'source':
        return [h.sourceName, h.externalId ? t('report.listingId', { id: h.externalId }) : undefined].filter(Boolean).join(' · ');
    }
  };
  const [a, b] = homes;
  const rows = REPORT_ROWS.map((key): ReportRow => {
    const va = cell(key, a);
    const vb = cell(key, b);
    return { key, label: t(`report.rows.${key}`), a: va ?? notStated, b: vb ?? notStated, missing: [va === undefined, vb === undefined] };
  });
  const column = (h: ReportHome): ReportColumn => ({
    heading: t('report.pick', { letter: h.letter }),
    title: h.title,
    place: [placeOf(h, lang, fmt.locale), h.building].filter(Boolean).join(' · '),
    source: [h.sourceName, h.externalId ? t('report.listingId', { id: h.externalId }) : undefined].filter(Boolean).join(' · '),
    url: h.url,
  });
  const notes = [...new Set(homes.map((h) => dataNote(h, t, fmt)))];
  for (const h of homes) if (h.fromRecord) notes.push(`${h.letter}: ${t('shortlist.missing')}`);
  return {
    columns: [column(a), column(b)],
    rows,
    summary: summaryText(a, b, t, fmt, lang),
    notes,
    disclaimer: t('report.disclaimer'),
  };
}

export function reportDocument(text: ReportText, t: TFunction, lang: Lang, generatedOn: string): ReportDocument {
  return {
    lang,
    title: t('report.title'),
    generatedOn: t('report.generatedOn', { date: generatedOn }),
    intro: t('report.intro'),
    columns: text.columns,
    rows: text.rows.map(({ label, a, b }) => ({ label, a, b })),
    summaryTitle: t('report.summaryTitle'),
    summary: text.summary,
    notes: text.notes,
    disclaimer: text.disclaimer,
    openListing: t('report.openListing'),
  };
}
