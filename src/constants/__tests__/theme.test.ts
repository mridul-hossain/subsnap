import { composite, contrastRatio } from '@/constants/contrast';
import { Backdrop, Colors } from '@/constants/theme';

describe('contrastRatio', () => {
  it('matches the WCAG reference values', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 1);
    expect(contrastRatio('#FFFFFF', '#FFFFFF')).toBeCloseTo(1, 5);
    expect(contrastRatio('#777777', '#FFFFFF')).toBeCloseTo(4.48, 2);
  });

  it('is symmetric', () => {
    expect(contrastRatio('#0062CC', '#F2F2F7')).toBeCloseTo(
      contrastRatio('#F2F2F7', '#0062CC'),
      10,
    );
  });

  it('rejects colours it cannot measure', () => {
    expect(() => contrastRatio('rgba(0,0,0,0.5)', '#FFFFFF')).toThrow();
  });
});

// Every foreground a screen may put text in, against every opaque surface text sits on (ADR-014: WCAG 2.2 AA).
const TEXT = ['text', 'textSecondary', 'tint', 'danger', 'success', 'warning'] as const;
const SURFACES = ['background', 'backgroundElement', 'surface', 'groupedBackground'] as const;

describe.each(['light', 'dark'] as const)('%s theme', (scheme) => {
  const c = Colors[scheme];
  it.each(TEXT.flatMap((fg) => SURFACES.map((bg) => [fg, bg] as const)))(
    '%s on %s meets 4.5:1',
    (fg, bg) => {
      expect(contrastRatio(c[fg], c[bg])).toBeGreaterThanOrEqual(4.5);
    },
  );

  it('white text on the tint fill meets 4.5:1 (primary buttons)', () => {
    expect(contrastRatio(c.onTint, c.tint)).toBeGreaterThanOrEqual(4.5);
  });

  it('button text on the danger fill meets 4.5:1 (destructive buttons)', () => {
    expect(contrastRatio(c.onTint, c.danger)).toBeGreaterThanOrEqual(4.5);
  });

  it.each([...SURFACES.map((bg) => c[bg]), ...Backdrop[scheme].stops])(
    'the field border (textSecondary) on %s meets 3:1',
    (bg) => {
      expect(contrastRatio(c.textSecondary, bg)).toBeGreaterThanOrEqual(3);
    },
  );

  it('the danger icon on its soft badge meets 3:1 (non-text contrast)', () => {
    expect(contrastRatio(c.danger, c.dangerSoft)).toBeGreaterThanOrEqual(3);
  });

  it('the Google button text meets 4.5:1 and its border 3:1 on its fill', () => {
    expect(contrastRatio(c.googleButtonText, c.googleButtonFill)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(c.googleButtonBorder, c.googleButtonFill)).toBeGreaterThanOrEqual(3);
  });
});

describe('composite', () => {
  it('blends an rgba colour over an opaque one', () => {
    expect(composite('rgba(255,255,255,0.5)', '#000000')).toBe('#808080');
    expect(composite('rgba(0,0,0,0)', '#123456')).toBe('#123456');
    expect(composite('#ABCDEF', '#000000')).toBe('#ABCDEF');
  });
});

// Glass cards float over the app-owned backdrop (ADR-014): text must stay legible over every backdrop stop.
describe.each(['light', 'dark'] as const)('%s glass over the backdrop', (scheme) => {
  const c = Colors[scheme];
  const cases = TEXT.flatMap((fg) => Backdrop[scheme].stops.map((stop) => [fg, stop] as const));
  it.each(cases)('%s on glass over %s meets 4.5:1', (fg, stop) => {
    expect(contrastRatio(c[fg], composite(c.glassFill, stop))).toBeGreaterThanOrEqual(4.5);
  });
  it.each(Backdrop[scheme].stops)('large title text directly on %s meets 4.5:1', (stop) => {
    expect(contrastRatio(c.text, stop)).toBeGreaterThanOrEqual(4.5);
  });
});
