import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { LanguagePicker } from '@/components/language-picker';
import i18n, { getLanguageChoice, initI18n, setLanguage } from '@/i18n';

beforeAll(() => initI18n('en-CA'));
beforeEach(() => act(() => setLanguage('en-CA')));

const names = () => screen.getAllByRole('radio').map((r) => r.props.accessibilityLabel);

it('keeps its order, heading and group label, and names each language in that language', async () => {
  await render(<LanguagePicker />);
  const title = i18n.t('screens.settings.language');
  expect(screen.getByRole('header', { name: title })).toBeTruthy();
  expect(screen.getByLabelText(title)).toHaveProp('accessibilityRole', 'radiogroup');
  const languages = ['English (Canada)', 'English (US)', 'Français (Canada)'];
  expect(names()).toEqual([i18n.t('screens.settings.languageSystem'), ...languages]);
  await act(() => setLanguage('fr-CA'));
  expect(names()).toEqual(['Langue de l’appareil', ...languages]);
});

it('starts from the saved choice and keeps one option checked after each change', async () => {
  await act(() => setLanguage('en-US'));
  await render(<LanguagePicker />);
  expect(screen.getByRole('radio', { checked: true })).toHaveProp(
    'accessibilityLabel',
    'English (US)',
  );
  for (const name of ['Français (Canada)', 'English (Canada)']) {
    await fireEvent.press(screen.getByRole('radio', { name }));
    expect(screen.getByRole('radio', { checked: true })).toHaveProp('accessibilityLabel', name);
  }
  expect(getLanguageChoice()).toBe('en-CA');
  expect(i18n.language).toBe('en-CA');
});
