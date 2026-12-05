import { D } from '@/lib/finance';

/** Decimals to show an area with: as precise as the source states it ("58,16 m²"), whole when it is whole ("60 m²"). */
export function areaDigits(areaSqm: string): number {
  return D(areaSqm).isInteger() ? 0 : 2;
}
