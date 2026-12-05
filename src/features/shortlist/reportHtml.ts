/**
 * The comparison report as a printable page: both homes named with their
 * sources and links, the facts side by side, the summary, where the data
 * comes from and the disclaimer. Every string arrives already translated and
 * formatted; this only lays it out, escaped.
 */
import { brand } from '@/brand';
import { escapeHtml } from '@/lib/html';

export interface ReportColumn {
  /** "A evi" */
  readonly heading: string;
  readonly title: string;
  /** "Malinova Dolina, Sofya · 1+1 · 58,16 m²" */
  readonly place: string;
  /** "Bulgarian Properties · İlan no. AD91534BG" */
  readonly source: string;
  readonly url?: string;
}

export interface ReportDocument {
  readonly lang: string;
  readonly title: string;
  readonly generatedOn: string;
  readonly intro: string;
  readonly columns: readonly [ReportColumn, ReportColumn];
  readonly rows: readonly { readonly label: string; readonly a: string; readonly b: string }[];
  readonly summaryTitle: string;
  readonly summary: string;
  readonly notes: readonly string[];
  readonly disclaimer: string;
  readonly openListing: string;
}

function column(c: ReportColumn, openListing: string): string {
  const link = c.url
    ? `<div class="link"><a href="${escapeHtml(c.url)}">${escapeHtml(openListing)}</a><br/><span class="url">${escapeHtml(c.url)}</span></div>`
    : '';
  return `<th scope="col"><div class="letter">${escapeHtml(c.heading)}</div><div class="home">${escapeHtml(c.title)}</div><div class="muted">${escapeHtml(
    c.place,
  )}</div><div class="muted">${escapeHtml(c.source)}</div>${link}</th>`;
}

export function comparisonReportHtml(doc: ReportDocument): string {
  const p = brand.palette;
  const [a, b] = doc.columns;
  return `<!DOCTYPE html><html lang="${escapeHtml(doc.lang)}"><head><meta charset="utf-8"/><title>${escapeHtml(doc.title)}</title>
<style>
  @page { margin: 22mm 18mm; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: -apple-system, 'Helvetica Neue', Roboto, Arial, sans-serif; color: ${p.ink}; font-size: 11.5px; line-height: 1.45; background: #fff; }
  header { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid ${p.forest}; padding-bottom: 8px; margin-bottom: 16px; }
  .brand { font-family: Georgia, 'Times New Roman', serif; font-size: 16px; letter-spacing: 3px; color: ${p.forest}; }
  h1 { font-family: Georgia, 'Times New Roman', serif; font-weight: 500; font-size: 24px; margin: 0 0 4px; }
  h2 { font-size: 11px; text-transform: uppercase; letter-spacing: 1px; color: #4A5B54; margin: 20px 0 6px; }
  .muted { color: #4A5B54; }
  table { width: 100%; border-collapse: collapse; table-layout: fixed; }
  th, td { text-align: left; vertical-align: top; padding: 7px 8px; border-bottom: 1px solid ${p.rule}; }
  thead th { border-bottom: 2px solid ${p.ink}; font-weight: 400; }
  th.label, td.label { width: 26%; color: #4A5B54; font-weight: 600; }
  td.value { font-variant-numeric: tabular-nums; }
  .letter { font-size: 10px; text-transform: uppercase; letter-spacing: 1px; color: ${p.terracotta}; font-weight: 700; }
  .home { font-family: Georgia, 'Times New Roman', serif; font-size: 14px; margin: 2px 0; }
  .link { margin-top: 4px; }
  .link a { color: ${p.forest}; font-weight: 600; }
  .url { font-size: 9px; color: #4A5B54; word-break: break-all; }
  .summary { border-left: 3px solid ${p.terracotta}; padding: 6px 10px; background: ${p.paper}; }
  .notes { margin-top: 18px; font-size: 10px; color: #4A5B54; }
  .notes p { margin: 0 0 4px; }
</style></head><body>
<header><div class="brand">${escapeHtml(brand.appName)}</div><div class="muted">${escapeHtml(doc.generatedOn)}</div></header>
<h1>${escapeHtml(doc.title)}</h1>
<p class="muted">${escapeHtml(doc.intro)}</p>
<table>
<thead><tr><th class="label" scope="col"></th>${column(a, doc.openListing)}${column(b, doc.openListing)}</tr></thead>
<tbody>
${doc.rows.map((r) => `<tr><td class="label">${escapeHtml(r.label)}</td><td class="value">${escapeHtml(r.a)}</td><td class="value">${escapeHtml(r.b)}</td></tr>`).join('\n')}
</tbody>
</table>
<h2>${escapeHtml(doc.summaryTitle)}</h2>
<p class="summary">${escapeHtml(doc.summary)}</p>
<div class="notes">${doc.notes.map((n) => `<p>${escapeHtml(n)}</p>`).join('')}<p>${escapeHtml(doc.disclaimer)}</p></div>
</body></html>`;
}
