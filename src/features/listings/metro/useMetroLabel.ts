/** How far a listing is from the metro, in words, or that it is unknown. */
import { useFormat, type Formatters } from '@/hooks/useFormat';
import { useTranslation } from '@/i18n';

import type { Listing } from '../types';
import { hasMetroData, nearestMetro } from './distance';

export function distanceLabel(meters: number, fmt: Formatters): string {
  return meters >= 1000 ? `${fmt.number(meters / 1000, 1)} km` : `${fmt.number(meters)} m`;
}

/** "≈ 360 m to Musagenitsa metro"; undefined for a market without metro data. */
export function useMetroLabel(listing: Listing): string | undefined {
  const { t } = useTranslation();
  const fmt = useFormat();
  if (!hasMetroData(listing.market)) return undefined;
  const metro = nearestMetro(listing);
  if (!metro) return t('assistant.metro.unknown');
  const values = { distance: distanceLabel(metro.meters, fmt), station: metro.station.name };
  return metro.approximate ? t('assistant.metro.approx', values) : t('assistant.metro.distance', values);
}
