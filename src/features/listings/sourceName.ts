/**
 * A listing source as the user reads it. Demo sources get a name in the app's
 * language that says they are samples; live sources keep their own name.
 */
import type { TFunction } from 'i18next';

import type { ListingSource } from './types';

const DEMO_NAMES = { demo: 'listings.demoSource.main', 'demo-agency': 'listings.demoSource.agency' } as const;

export function sourceName(source: ListingSource, t: TFunction): string {
  const key = source.kind === 'demo' ? DEMO_NAMES[source.id as keyof typeof DEMO_NAMES] : undefined;
  return key ? t(key) : source.name;
}
