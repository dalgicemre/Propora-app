/**
 * Semantic color tokens for light and dark mode, derived from the brand
 * palette. Components use only these semantic names, never raw hex values,
 * so a rebrand is a palette change. Text/background pairs are verified for
 * WCAG AA contrast in src/theme/__tests__/contrast.test.ts.
 */
import { brand } from '@/brand';

const p = brand.palette;

export interface ColorTokens {
  /** Screen background. */
  readonly background: string;
  /** Cards and grouped content. */
  readonly surface: string;
  /** Raised elements on a surface (inputs, chips). */
  readonly surfaceMuted: string;
  readonly border: string;
  readonly borderStrong: string;
  readonly text: string;
  readonly textSecondary: string;
  readonly textTertiary: string;
  /** Brand accent for fills, highlights and selected states. */
  readonly accent: string;
  /** Accent usable as text on `background` / `surface` (AA contrast). */
  readonly accentText: string;
  /** Primary action: fill and its label. */
  readonly primary: string;
  readonly onPrimary: string;
  readonly positive: string;
  readonly positiveSoft: string;
  readonly negative: string;
  readonly negativeSoft: string;
  readonly warning: string;
  readonly warningSoft: string;
  readonly info: string;
  readonly infoSoft: string;
  /**
   * Categorical chart series in a FIXED order (never cycled; fold extras into
   * "Other"). Order and steps were validated for colorblind separation and
   * 3:1 contrast in both modes with the dataviz palette validator:
   * gold, blue, emerald, orange, violet, rose.
   */
  readonly chart: readonly string[];
  readonly overlay: string;
  readonly skeleton: string;
}

export const lightColors: ColorTokens = {
  background: p.ivory,
  surface: '#FFFFFF',
  surfaceMuted: '#EFEBE3',
  border: '#E4DED3',
  borderStrong: '#CFC7B8',
  text: p.midnight,
  textSecondary: '#4F5B6B',
  textTertiary: '#6B7686',
  accent: p.champagne,
  accentText: '#7D6128',
  primary: p.midnight,
  onPrimary: p.ivory,
  positive: '#1F7354',
  positiveSoft: '#E2F1EA',
  negative: '#A8402F',
  negativeSoft: '#F6E3DF',
  warning: '#8A5D0B',
  warningSoft: '#F5EBD6',
  info: '#2F5B8A',
  infoSoft: '#E1EAF4',
  chart: ['#A8781E', '#2F6FBF', '#14A07C', '#C4652C', '#7856D8', '#D0597F'],
  overlay: 'rgba(11, 20, 32, 0.45)',
  skeleton: '#E9E4DA',
};

export const darkColors: ColorTokens = {
  background: p.midnight,
  surface: '#111C2A',
  surfaceMuted: '#182638',
  border: '#1F2E42',
  borderStrong: '#2C3F58',
  text: p.ivory,
  textSecondary: p.slate,
  textTertiary: '#8391A6',
  accent: p.champagne,
  accentText: p.champagne,
  primary: p.champagne,
  onPrimary: p.midnight,
  positive: '#4FB58E',
  positiveSoft: '#123227',
  negative: '#E5806F',
  negativeSoft: '#3A1E1B',
  warning: '#E3B55B',
  warningSoft: '#33290F',
  info: '#8DB4E2',
  infoSoft: '#15263B',
  chart: ['#BE9244', '#4A86D8', '#1E9E7A', '#D0703A', '#8E78E8', '#D35F8A'],
  overlay: 'rgba(0, 0, 0, 0.6)',
  skeleton: '#1A2738',
};
