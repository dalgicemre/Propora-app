/**
 * PDF reports rendered from HTML with expo-print, then shared with the
 * system share sheet. All figures come from the deterministic engine; the
 * report repeats the disclaimer and the source tag of every input.
 */
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import type { TFunction } from 'i18next';
import { Platform } from 'react-native';

import { brand } from '@/brand';
import type { SavedAnalysis } from '@/domain/types';
import type { PortfolioSummary } from '@/domain/portfolio';
import { countryName } from '@/domain/reference';
import type { AnalysisResults } from '@/features/analysis/compute';
import type { Formatters } from '@/hooks/useFormat';
import type { Decimal, Metric } from '@/lib/finance';

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

function page(title: string, body: string, t: TFunction, generatedOn: string): string {
  const p = brand.palette;
  return `<!DOCTYPE html><html><head><meta charset="utf-8"/><title>${escapeHtml(title)}</title>
<style>
  @page { margin: 28px; }
  body { font-family: -apple-system, 'Helvetica Neue', Roboto, Arial, sans-serif; color: ${p.midnight}; font-size: 11px; line-height: 1.45; }
  header { border-bottom: 2px solid ${p.champagne}; padding-bottom: 10px; margin-bottom: 18px; display: flex; justify-content: space-between; align-items: flex-end; }
  .brand { font-family: Georgia, 'Times New Roman', serif; font-size: 18px; letter-spacing: 3px; }
  .muted { color: #5B6675; }
  h1 { font-family: Georgia, 'Times New Roman', serif; font-weight: 500; font-size: 22px; margin: 0 0 4px; }
  h2 { font-size: 12px; text-transform: uppercase; letter-spacing: 1px; color: #5B6675; margin: 22px 0 8px; }
  table { width: 100%; border-collapse: collapse; }
  td, th { padding: 5px 6px; border-bottom: 1px solid #E5E1D8; text-align: left; vertical-align: top; }
  th { font-weight: 600; color: #5B6675; }
  td.num, th.num { text-align: right; font-variant-numeric: tabular-nums; }
  .grid { display: flex; flex-wrap: wrap; gap: 10px; }
  .tile { width: 31%; border: 1px solid #E5E1D8; border-radius: 8px; padding: 8px; }
  .tile .v { font-size: 15px; font-weight: 600; }
  .flag { margin: 4px 0; }
  .disclaimer { margin-top: 24px; padding: 10px; background: ${p.ivory}; border-radius: 8px; font-size: 9.5px; color: #5B6675; }
</style></head><body>
<header><div class="brand">${escapeHtml(brand.appName)}</div><div class="muted">${escapeHtml(t('reports.generatedOn', { date: generatedOn }))}</div></header>
${body}
<div class="disclaimer">${escapeHtml(t('disclaimer.projection'))}<br/>${escapeHtml(brand.legal.entityName)} · ${escapeHtml(brand.web.websiteUrl)}<br/>© ${new Date().getFullYear()} ${escapeHtml(brand.legal.copyrightHolder)}</div>
</body></html>`;
}

function metricText(m: Metric<Decimal>, fn: (d: Decimal) => string, t: TFunction): string {
  return m.ok ? fn(m.value) : `${t('common.notAvailable')} — ${t(`unavailable.${m.reason}`)}`;
}

function rows(items: readonly (readonly [string, string])[]): string {
  return `<table>${items.map(([k, v]) => `<tr><td>${escapeHtml(k)}</td><td class="num">${escapeHtml(v)}</td></tr>`).join('')}</table>`;
}

function tiles(items: readonly (readonly [string, string])[]): string {
  return `<div class="grid">${items
    .map(([k, v]) => `<div class="tile"><div class="muted">${escapeHtml(k)}</div><div class="v">${escapeHtml(v)}</div></div>`)
    .join('')}</div>`;
}

export function analysisReportHtml(args: {
  saved: Pick<SavedAnalysis, 'name' | 'city' | 'country' | 'propertyType' | 'priceKind' | 'provenance'>;
  results: AnalysisResults;
  t: TFunction;
  fmt: Formatters;
  today: string;
}): string {
  const { saved, results, t, fmt } = args;
  const { analysis: a, projection: p, quality, flags } = results;
  const c = a.currency;
  const money = (d: Decimal) => fmt.money(d, c);
  const pct = (d: Decimal) => fmt.percent(d);
  const location = [saved.city, saved.country ? countryName(saved.country, fmt.locale) : undefined].filter(Boolean).join(', ');

  const body = `
<h1>${escapeHtml(saved.name)}</h1>
<div class="muted">${escapeHtml([t(`propertyType.${saved.propertyType}`), location, t(`priceKind.${saved.priceKind}`)].filter(Boolean).join(' · '))}</div>
<h2>${escapeHtml(t('reports.keyMetrics'))}</h2>
${tiles([
  [t('metrics.monthlyCashFlow'), fmt.money(a.monthlyCashFlow, c, { signed: true })],
  [t('metrics.netYield'), metricText(a.metrics.netRentalYield, pct, t)],
  [t('metrics.grossYield'), metricText(a.metrics.grossRentalYield, pct, t)],
  [t('metrics.capRate'), metricText(a.metrics.capRate, pct, t)],
  [t('metrics.cashOnCash'), metricText(a.metrics.cashOnCash, pct, t)],
  [t('metrics.initialCash'), money(a.initialCashInvested)],
  [t('metrics.dscr'), metricText(a.metrics.debtServiceCoverage, (d) => fmt.multiple(d), t)],
  [t('metrics.loanToValue'), metricText(a.metrics.loanToValue, pct, t)],
  [t('metrics.breakEvenOccupancy'), metricText(a.metrics.breakEvenOccupancy, pct, t)],
])}
<h2>${escapeHtml(t('results.acquisition'))}</h2>
${rows([
  [t('results.purchasePrice'), money(a.acquisition.purchasePrice)],
  [t('results.transactionCosts'), money(a.acquisition.transactionCosts)],
  [t('results.initialCapex'), money(a.acquisition.initialCapex)],
  ...(a.financing
    ? ([
        [t('results.loan'), money(a.financing.loanAmount)],
        [t('results.loanFees'), money(a.financing.fees)],
      ] as const)
    : []),
  [t('results.cashNeeded'), money(a.initialCashInvested)],
])}
<h2>${escapeHtml(t('results.operating'))}</h2>
${rows([
  [t('results.scheduledRent'), money(a.firstYear.scheduledRent)],
  [t('results.vacancyLoss'), money(a.firstYear.vacancyLoss.negated())],
  [t('results.otherIncome'), money(a.firstYear.otherIncome)],
  [t('results.operatingExpenses'), money(a.firstYear.operatingExpenses.negated())],
  [t('metrics.noi'), money(a.firstYear.noi)],
  [t('results.capexReserve'), money(a.firstYear.capexReserve.negated())],
  [t('results.debtService'), money(a.firstYear.debtService.negated())],
  [t('results.cashFlow'), money(a.firstYear.cashFlow)],
])}
<h2>${escapeHtml(t('results.projection'))} · ${escapeHtml(t('common.years', { count: p.holdingPeriodYears }))}</h2>
${rows([
  [t('metrics.irrNominal'), metricText(p.nominal.irr, pct, t)],
  [t('metrics.irrReal'), metricText(p.real.irr, pct, t)],
  [t('metrics.npv'), metricText(p.npv, money, t)],
  [t('metrics.equityMultiple'), metricText(p.equityMultiple, (d) => fmt.multiple(d), t)],
  [t('results.salePrice'), money(p.exit.salePrice)],
  [t('results.netProceeds'), money(p.exit.netSaleProceeds)],
  [t('metrics.totalProfit'), money(p.totalProfit)],
])}
<h2>${escapeHtml(t('risk.title'))}</h2>
${
  flags.length
    ? flags
        .map((f) => `<div class="flag"><b>${escapeHtml(t(`risk.severity.${f.severity}`))}:</b> ${escapeHtml(t(`risk.${f.code}.title`))}</div>`)
        .join('')
    : `<div>${escapeHtml(t('risk.none'))}</div>`
}
<h2>${escapeHtml(t('quality.title'))}</h2>
${rows([
  [t('quality.completeness'), fmt.percent(quality.completeness, 0)],
  [t('quality.reliability'), fmt.percent(quality.reliability, 0)],
  ...Object.entries(saved.provenance).map(
    ([field, prov]) => [t(`quality.field.${field as keyof typeof saved.provenance}`), t(`provenance.${prov}`)] as const,
  ),
])}`;
  return page(saved.name, body, t, fmt.date(args.today));
}

export function portfolioReportHtml(args: { summary: PortfolioSummary; t: TFunction; fmt: Formatters; today: string }): string {
  const { summary: s, t, fmt } = args;
  const c = s.reportingCurrency;
  const pct = (d: Decimal) => fmt.percent(d);
  const body = `
<h1>${escapeHtml(t('reports.portfolio'))}</h1>
<div class="muted">${escapeHtml(t('portfolio.subtitle', { count: s.propertyCount }))} · ${escapeHtml(c)}</div>
<h2>${escapeHtml(t('reports.keyMetrics'))}</h2>
${tiles([
  [t('metrics.marketValue'), fmt.money(s.totalMarketValue, c, { wholeUnits: true })],
  [t('metrics.equity'), fmt.money(s.totalEquity, c, { wholeUnits: true })],
  [t('metrics.loanBalance'), fmt.money(s.totalLoanBalance, c, { wholeUnits: true })],
  [t('metrics.monthlyRent'), fmt.money(s.monthlyRentalIncome, c)],
  [t('metrics.monthlyCashFlow'), fmt.money(s.monthlyNetCashFlow, c, { signed: true })],
  [t('metrics.noi'), fmt.money(s.annualNoi, c)],
  [t('metrics.grossYield'), metricText(s.grossYield, pct, t)],
  [t('metrics.netYield'), metricText(s.netYield, pct, t)],
  [t('metrics.loanToValue'), metricText(s.loanToValue, pct, t)],
])}
${
  s.unconvertedCurrencies.length
    ? `<p class="muted">${escapeHtml(t('home.unconvertedBody', { currencies: s.unconvertedCurrencies.join(', '), reporting: c }))}</p>`
    : ''
}
<h2>${escapeHtml(t('reports.properties'))}</h2>
<table><tr><th>${escapeHtml(t('property.fields.name'))}</th><th>${escapeHtml(t('property.fields.country'))}</th><th class="num">${escapeHtml(
    t('metrics.marketValue'),
  )}</th><th class="num">${escapeHtml(t('metrics.loanBalance'))}</th><th class="num">${escapeHtml(t('metrics.monthlyCashFlow'))}</th></tr>
${s.positions
  .map(
    (pos) =>
      `<tr><td>${escapeHtml(pos.property.name)}${pos.property.isDemo ? ` (${escapeHtml(t('common.sample'))})` : ''}</td><td>${escapeHtml(
        countryName(pos.property.country, fmt.locale),
      )}</td><td class="num">${escapeHtml(fmt.money(pos.marketValue, pos.property.currency, { wholeUnits: true }))}</td><td class="num">${escapeHtml(
        fmt.money(pos.loanBalance, pos.property.currency, { wholeUnits: true }),
      )}</td><td class="num">${escapeHtml(fmt.money(pos.monthlyNetCashFlow, pos.property.currency, { signed: true }))}</td></tr>`,
  )
  .join('')}
</table>
<h2>${escapeHtml(t('home.allocationCountry'))}</h2>
${rows(s.byCountry.map((a) => [countryName(a.key, fmt.locale), fmt.percent(a.share, 1)] as const))}`;
  return page(t('reports.portfolio'), body, t, fmt.date(args.today));
}

/** Renders the HTML to a PDF and opens the share sheet (print dialog on web). */
export async function sharePdf(html: string, title: string): Promise<void> {
  if (Platform.OS === 'web') {
    await Print.printAsync({ html });
    return;
  }
  const { uri } = await Print.printToFileAsync({ html });
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: title });
  } else {
    await Print.printAsync({ uri });
  }
}
