/** Spacing, radii, typography and motion tokens shared by every component. */
import { Platform, type TextStyle } from 'react-native';

export const spacing = {
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  xxxl: 48,
} as const;

/** Editorial, not bubbly: controls 6, cards and photos 10, sheets 18. */
export const radii = {
  sm: 6,
  md: 10,
  lg: 12,
  xl: 18,
  pill: 999,
} as const;

/** Font family names registered in src/theme/fonts.ts. */
export const fontFamilies = {
  display: 'Newsreader_500Medium',
  displayItalic: 'Newsreader_500Medium_Italic',
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
} as const;

export type TextVariant =
  | 'display'
  | 'title1'
  | 'title2'
  | 'title3'
  | 'headline'
  | 'body'
  | 'callout'
  | 'subhead'
  | 'footnote'
  | 'caption'
  | 'overline'
  | 'figureXL'
  | 'figureL'
  | 'figureM'
  | 'figureS';

export const typography: Readonly<Record<TextVariant, TextStyle>> = {
  display: { fontFamily: fontFamilies.display, fontSize: 34, lineHeight: 40, letterSpacing: -0.4 },
  title1: { fontFamily: fontFamilies.display, fontSize: 28, lineHeight: 34, letterSpacing: -0.3 },
  title2: { fontFamily: fontFamilies.semibold, fontSize: 20, lineHeight: 26, letterSpacing: -0.2 },
  /** Serif: a listing's place on its card, a section of a report. */
  title3: { fontFamily: fontFamilies.display, fontSize: 21, lineHeight: 26, letterSpacing: -0.2 },
  headline: { fontFamily: fontFamilies.semibold, fontSize: 16, lineHeight: 22 },
  body: { fontFamily: fontFamilies.regular, fontSize: 16, lineHeight: 23 },
  callout: { fontFamily: fontFamilies.regular, fontSize: 15, lineHeight: 21 },
  subhead: { fontFamily: fontFamilies.medium, fontSize: 14, lineHeight: 19 },
  footnote: { fontFamily: fontFamilies.regular, fontSize: 13, lineHeight: 18 },
  caption: { fontFamily: fontFamilies.medium, fontSize: 12, lineHeight: 16 },
  overline: { fontFamily: fontFamilies.semibold, fontSize: 11, lineHeight: 14, letterSpacing: 1.1, textTransform: 'uppercase' },
  figureXL: { fontFamily: fontFamilies.semibold, fontSize: 38, lineHeight: 44, letterSpacing: -1, fontVariant: ['tabular-nums'] },
  figureL: { fontFamily: fontFamilies.semibold, fontSize: 26, lineHeight: 32, letterSpacing: -0.5, fontVariant: ['tabular-nums'] },
  figureM: { fontFamily: fontFamilies.semibold, fontSize: 19, lineHeight: 24, letterSpacing: -0.2, fontVariant: ['tabular-nums'] },
  figureS: { fontFamily: fontFamilies.medium, fontSize: 15, lineHeight: 20, fontVariant: ['tabular-nums'] },
};

/** Upper bound for Dynamic Type scaling of large figures, so layouts stay intact. */
export const maxFontScale: Readonly<Partial<Record<TextVariant, number>>> = {
  display: 1.4,
  title1: 1.5,
  figureXL: 1.3,
  figureL: 1.4,
  figureM: 1.6,
};

export const motion = {
  fast: 150,
  normal: 240,
  slow: 380,
} as const;

export const hitSlop = { top: 8, bottom: 8, left: 8, right: 8 } as const;

export const isIOS = Platform.OS === 'ios';
