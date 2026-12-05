import { darkColors, lightColors, type ColorTokens } from '../colors';
import { contrastRatio } from '../contrast';

const AA_TEXT = 4.5;
const AA_LARGE = 3;

describe.each([
  ['light', lightColors],
  ['dark', darkColors],
] as [string, ColorTokens][])('%s theme meets WCAG AA', (_name, c) => {
  it.each([
    ['text on background', c.text, c.background],
    ['text on surface', c.text, c.surface],
    ['text on muted surface', c.text, c.surfaceMuted],
    ['secondary text on background', c.textSecondary, c.background],
    ['secondary text on surface', c.textSecondary, c.surface],
    ['tertiary text on surface', c.textTertiary, c.surface],
    ['tertiary text on background', c.textTertiary, c.background],
    ['tertiary text on muted surface', c.textTertiary, c.surfaceMuted],
    ['accent text on muted surface', c.accentText, c.surfaceMuted],
    ['accent text on background', c.accentText, c.background],
    ['accent text on surface', c.accentText, c.surface],
    ['primary button label', c.onPrimary, c.primary],
    ['positive on surface', c.positive, c.surface],
    ['negative on surface', c.negative, c.surface],
    ['warning on surface', c.warning, c.surface],
    ['info on surface', c.info, c.surface],
    ['positive on its badge', c.positive, c.positiveSoft],
    ['negative on its badge', c.negative, c.negativeSoft],
    ['warning on its badge', c.warning, c.warningSoft],
    ['info on its badge', c.info, c.infoSoft],
  ])('%s', (_label, fg, bg) => {
    expect(contrastRatio(fg, bg)).toBeGreaterThanOrEqual(AA_TEXT);
  });

  it.each([
    ['control outline on background', c.outline, c.background],
    ['control outline on surface', c.outline, c.surface],
    ['focus ring on background', c.focus, c.background],
    ['focus ring on surface', c.focus, c.surface],
  ])('%s clears 3:1', (_label, fg, bg) => {
    expect(contrastRatio(fg, bg)).toBeGreaterThanOrEqual(AA_LARGE);
  });

  it('every chart series clears 3:1 against the surface', () => {
    for (const series of c.chart) expect(contrastRatio(series, c.surface)).toBeGreaterThanOrEqual(AA_LARGE);
  });
});
