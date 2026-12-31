import { switchColors } from '@/components/form/switch-field';
import { contrastRatio } from '@/constants/contrast';
import { Colors } from '@/constants/theme';

// WCAG 2.2 AA non-text contrast (3:1) for the switch in its `backgroundElement` box.
describe.each(['light', 'dark'] as const)('%s switch', (scheme) => {
  const c = Colors[scheme];
  it.each([true, false])('on Android the thumb stands out from track and field (on: %s)', (on) => {
    const { thumb, track } = switchColors('android', on);
    expect(contrastRatio(c[thumb], c[track])).toBeGreaterThanOrEqual(3);
    expect(contrastRatio(c[thumb], c.backgroundElement)).toBeGreaterThanOrEqual(3);
  });

  it.each([true, false])('on iOS the track stands out from thumb and field (on: %s)', (on) => {
    const { thumb, track } = switchColors('ios', on);
    expect(contrastRatio(c[thumb], c[track])).toBeGreaterThanOrEqual(3);
    expect(contrastRatio(c[track], c.backgroundElement)).toBeGreaterThanOrEqual(3);
  });
});
