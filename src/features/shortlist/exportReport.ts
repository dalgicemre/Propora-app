/**
 * Exports the comparison report on iOS and Android: rendered to a PDF and
 * handed to the system share sheet (save to Files, mail, messages…). The web
 * build prints instead: see exportReport.web.ts.
 */
import { sharePdf } from '@/features/reports/pdf';

/** What the report's export button does on this platform. */
export const REPORT_EXPORT: 'print' | 'share' = 'share';

export async function exportReport(html: string, title: string): Promise<void> {
  await sharePdf(html, title);
}
