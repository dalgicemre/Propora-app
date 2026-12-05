/**
 * Prints the comparison report in a browser. expo-print's web printAsync
 * prints the whole app window and ignores the report's HTML, so the report
 * goes into a hidden frame of its own and that frame is printed: the
 * browser's dialog then prints it or saves it as a PDF.
 */

/** What the report's export button does on this platform. */
export const REPORT_EXPORT: 'print' | 'share' = 'print';

const FRAME_ID = 'propora-report-print';

export async function exportReport(html: string, title: string): Promise<void> {
  document.getElementById(FRAME_ID)?.remove();
  const frame = document.createElement('iframe');
  frame.id = FRAME_ID;
  frame.title = title;
  frame.setAttribute('aria-hidden', 'true');
  frame.tabIndex = -1;
  Object.assign(frame.style, { position: 'fixed', right: '0', bottom: '0', width: '0', height: '0', border: '0', opacity: '0' });
  const loaded = new Promise<void>((resolve, reject) => {
    frame.onload = () => resolve();
    setTimeout(() => reject(new Error('report_not_loaded')), 10_000);
  });
  frame.srcdoc = html;
  document.body.appendChild(frame);
  await loaded;
  const win = frame.contentWindow;
  if (!win) throw new Error('report_not_loaded');
  // The frame stays until the next export replaces it, or a minute after the dialog closes: some browsers print after afterprint.
  win.addEventListener('afterprint', () => setTimeout(() => frame.remove(), 60_000));
  win.focus();
  win.print();
}
