/**
 * Straight-line distance from a listing to the nearest metro station.
 *
 * This is "as the crow flies", not a walking route: the real walk is longer.
 * It is only computed when the listing states a location; a listing without
 * one has no distance, and is never given one from its neighbourhood name.
 */
import type { Listing } from '../types';
import { SOFIA_METRO_STATIONS, type MetroStation } from './sofia';

const EARTH_RADIUS_M = 6_371_000;

/** Great-circle (haversine) distance in metres. */
export function distanceMeters(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

export interface MetroDistance {
  readonly station: MetroStation;
  /** Straight-line metres, rounded to 10 m. */
  readonly meters: number;
  /** The listing's location is approximate (for example the street, not the building). */
  readonly approximate: boolean;
}

/** Stations by market; only Sofia has metro data so far. */
const STATIONS_BY_MARKET: Readonly<Record<string, readonly MetroStation[]>> = { sofia: SOFIA_METRO_STATIONS };

export function hasMetroData(market: string): boolean {
  return (STATIONS_BY_MARKET[market]?.length ?? 0) > 0;
}

export function nearestMetro(l: Pick<Listing, 'market' | 'location'>): MetroDistance | undefined {
  const stations = STATIONS_BY_MARKET[l.market];
  if (!l.location || !stations?.length) return undefined;
  let best: { station: MetroStation; meters: number } | undefined;
  for (const s of stations) {
    const m = distanceMeters(l.location, s);
    if (!best || m < best.meters) best = { station: s, meters: m };
  }
  if (!best) return undefined;
  return { station: best.station, meters: Math.round(best.meters / 10) * 10, approximate: l.location.precision !== 'exact' };
}

/** Bands used for ranking, so a few metres' difference does not outweigh parking or price. */
export const METRO_BANDS_M = [500, 1000, 2000] as const;

/** 0 for ≤ 500 m, 1 for ≤ 1 km, 2 for ≤ 2 km, 3 beyond, 4 when unknown. */
export function metroBand(d: MetroDistance | undefined): number {
  if (!d) return METRO_BANDS_M.length + 1;
  const i = METRO_BANDS_M.findIndex((limit) => d.meters <= limit);
  return i === -1 ? METRO_BANDS_M.length : i;
}
