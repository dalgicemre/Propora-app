import { SOFIA_REFERENCE_LISTINGS } from '@/features/listings/demo/sofiaReference';
import { savedRecord } from '@/features/listings/saved';
import type { Formatters } from '@/hooks/useFormat';
import { i18n } from '@/i18n';

import { pickPair, pricePerSqm, reportHome, summarize } from '../compare';
import { comparisonReportHtml } from '../reportHtml';
import { reportDocument, reportText, summaryText } from '../reportText';

const [floor3, floor2, lux6, twoBed] = SOFIA_REFERENCE_LISTINGS;
const fmt = {
  money: (v: string) => `${Number(v).toLocaleString('tr-TR')} €`,
  number: (v: string | number, decimals = 0) => Number(v).toLocaleString('tr-TR', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }),
  date: (iso: string) => iso,
} as unknown as Formatters;
const t = i18n.t.bind(i18n);

beforeAll(async () => {
  await i18n.changeLanguage('tr');
});

describe('the comparison report', () => {
  it('names the stated differences of two flats in the same building: the floor and the buyer commission', () => {
    const a = reportHome('A', savedRecord(floor3!), floor3);
    const b = reportHome('B', savedRecord(floor2!), floor2);
    expect(summarize(a, b)).toEqual({
      price: { same: true },
      area: { same: true },
      otherCurrency: false,
      others: [
        { field: 'floor', a: 3, b: 2 },
        { field: 'commission', a: 'none', b: 'charged' },
      ],
    });
    expect(summaryText(a, b, t, fmt, 'tr')).toBe('Fiyatları ve alanları aynı. Farklar: kat (3. kat / 2. kat) ve alıcı komisyonu (Alınmıyor / Var).');
  });

  it('gives the price and area differences, and never compares a fact one source leaves out', () => {
    const a = reportHome('A', savedRecord(floor3!), floor3);
    const b = reportHome('B', savedRecord(lux6!), lux6);
    const s = summarize(a, b);
    expect(s.price).toEqual({ same: false, cheaper: 'A', difference: '35416', currency: 'EUR' });
    expect(s.area).toEqual({ same: false, larger: 'B', difference: '9.22' });
    // Lux Building 6 states no buyer commission: not a difference.
    expect(s.others.map((d) => d.field)).toEqual(['floor']);
    expect(summaryText(a, b, t, fmt, 'tr')).toBe('A, 35.416 € daha uygun. B, 9,22 m² daha geniş. Farklar: kat (3. kat / 6. kat).');
  });

  it('shows "Belirtilmemiş" for facts a source does not state, aligned row by row', () => {
    const text = reportText([reportHome('A', savedRecord(floor3!), floor3), reportHome('B', savedRecord(twoBed!), twoBed)], t, fmt, 'tr');
    const row = (key: string) => text.rows.find((r) => r.key === key)!;
    expect(text.rows.map((r) => r.key)).toEqual(['price', 'perSqm', 'area', 'rooms', 'floor', 'parking', 'commission', 'source']);
    expect(row('price')).toMatchObject({ label: 'Toplam fiyat', a: '139.584 €', b: '271.272 €' });
    expect(row('perSqm')).toMatchObject({ a: '2.400 €', b: '2.400 €' });
    expect(row('area')).toMatchObject({ a: '58,16 m²', b: '113,03 m²' });
    expect(row('rooms')).toMatchObject({ a: '1+1', b: '2+1' });
    expect(row('parking')).toMatchObject({ a: 'Belirtilmemiş', b: 'Belirtilmemiş', missing: [true, true] });
    expect(row('commission')).toMatchObject({ a: 'Alınmıyor', b: 'Belirtilmemiş', missing: [false, true] });
    expect(row('source').a).toBe('Bulgarian Properties · İlan no. AD91534BG');
    expect(text.notes).toEqual(['Örnek seçki: 2026-12-05 tarihli sabit kopya, canlı veri değil. Güncel fiyat ve durum için ilanı kaynağında aç.']);
  });

  it('falls back to the record kept when the listing can no longer be read, and says so', () => {
    const record = savedRecord(floor2!);
    const h = reportHome('B', record, null);
    expect(h).toMatchObject({ fromRecord: true, floor: 2, buyerCommission: 'charged', externalId: 'AD91533BG', url: floor2!.url });
    const text = reportText([reportHome('A', savedRecord(floor3!), floor3), h], t, fmt, 'tr');
    expect(text.notes).toContain('B: Bu ilan artık bulunamadı; kaydettiğin bilgiler gösteriliyor.');
  });

  it('identifies both homes and their sources in the printable page, escaped', () => {
    const homes = [reportHome('A', savedRecord(floor3!), floor3), reportHome('B', savedRecord(floor2!), floor2)] as const;
    const html = comparisonReportHtml(reportDocument(reportText(homes, t, fmt, 'tr'), t, 'tr', '5 Ara 2026'));
    expect(html).toContain('Karşılaştırma raporu');
    expect(html).toContain(floor3!.url!);
    expect(html).toContain(floor2!.url!);
    expect(html).toContain('İlan no. AD91534BG');
    expect(html).toContain('İlan no. AD91533BG');
    expect(html).toContain('Alıcı komisyonu');
    expect(html).not.toContain('<script');
  });

  it('works out the price per m² only from a stated area', () => {
    expect(pricePerSqm({ price: '139584', areaSqm: '58.16' })).toBe('2400');
    expect(pricePerSqm({ price: '139584' })).toBeUndefined();
  });

  it('picks two distinct saved homes', () => {
    const items = [savedRecord(floor3!), savedRecord(floor2!), savedRecord(lux6!)];
    expect(pickPair(items, lux6!.id, floor3!.id)?.map((s) => s.listingId)).toEqual([lux6!.id, floor3!.id]);
    expect(pickPair(items, floor3!.id, floor3!.id)?.map((s) => s.listingId)).toEqual([floor3!.id, floor2!.id]);
    expect(pickPair(items.slice(0, 1))).toBeUndefined();
  });
});
