/** Where an image component reads a listing photo from: the bundled file, or its web address. */
import type { ImageSource } from 'expo-image';

import type { ListingPhoto } from './types';

export function photoSource(p: ListingPhoto): ImageSource | number {
  return p.asset ?? { uri: p.uri };
}

/** A floor plan is shown whole, never cropped to fill the frame. */
export function photoFit(p: ListingPhoto): 'contain' | 'cover' {
  return p.kind === 'floor_plan' ? 'contain' : 'cover';
}
