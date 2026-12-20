import { contrastRatio } from '@/constants/contrast';
import { Colors } from '@/constants/theme';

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
});
