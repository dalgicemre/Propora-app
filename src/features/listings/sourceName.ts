/**
 * A listing source as the user reads it. Demo sources get a name in the app's
 * language that says they are samples; a live source the app knows gets its
 * name in the app's language; any other live source keeps its own name.
 */
import type { TFunction } from 'i18next';

import type { ListingSource, SourceReport } from './types';

const DEMO_NAMES = { demo: 'listings.demoSource.main', 'demo-agency': 'listings.demoSource.agency' } as const;
const LIVE_NAMES = { bcpea: 'listings.liveSource.bcpea' } as const;

function liveName(id: string, name: string, t: TFunction): string {
  const key = LIVE_NAMES[id as keyof typeof LIVE_NAMES];
  return key ? t(key) : name;
}

export function sourceName(source: ListingSource, t: TFunction): string {
  if (source.kind === 'live') return liveName(source.id, source.name, t);
  const key = DEMO_NAMES[source.id as keyof typeof DEMO_NAMES];
  return key ? t(key) : source.name;
}

/** The name of a live source in a search report. */
export function reportSourceName(report: SourceReport, t: TFunction): string {
  return liveName(report.id, report.name, t);
}
