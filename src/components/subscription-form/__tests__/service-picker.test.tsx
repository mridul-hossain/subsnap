import { fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';

import { ServicePicker } from '@/components/subscription-form/service-picker';
import i18n, { initI18n } from '@/i18n';

const services = [
  { id: 'flix', name: 'Testflix', regions: ['CA', 'US'] },
  { id: 'gym', name: 'Test Gym', regions: ['US'] },
];
const onPick = jest.fn();
const onType = jest.fn();

/** Keeps the values the way the form does. */
function Harness({ catalog = services, name = '' }) {
  const [value, setValue] = useState({ serviceId: null as string | null, customName: name });
  return (
    <ServicePicker
      services={catalog}
      region="CA"
      {...value}
      onPick={(serviceId) => {
        onPick(serviceId);
        setValue({ serviceId, customName: '' });
      }}
      onType={(customName) => {
        onType(customName);
        setValue({ serviceId: null, customName });
      }}
    />
  );
}

beforeAll(() => initI18n('en-CA'));
beforeEach(() => jest.clearAllMocks());
afterEach(() => i18n.changeLanguage('en-CA'));

const type = (text: string) => fireEvent.changeText(screen.getByLabelText('Service'), text);

it('suggests services from 2 letters and picks one', async () => {
  await render(<Harness />);
  await type('t');
  expect(screen.queryByRole('radio')).toBeNull();
  await type('te');
  expect(screen.getByText('2 matches')).toBeTruthy();
  await fireEvent.press(screen.getByRole('radio', { name: 'Testflix' }));
  expect(onPick).toHaveBeenCalledWith('flix');
  expect(screen.getByLabelText('Service')).toHaveProp('value', 'Testflix');
  expect(screen.getByText('Service selected.')).toBeTruthy();
  expect(screen.queryByRole('radio')).toBeNull();

  // Typing again starts a new search.
  await type('test g');
  expect(screen.getByText('1 match')).toBeTruthy();
  expect(screen.queryByText('Service selected.')).toBeNull();
});

it('keeps a typed name and closes the suggestions', async () => {
  await render(<Harness />);
  await type('Test');
  await fireEvent.press(screen.getByRole('radio', { name: 'Keep the name I typed' }));
  expect(onPick).not.toHaveBeenCalled();
  expect(screen.getByLabelText('Service')).toHaveProp('value', 'Test');
  expect(screen.queryByRole('radio')).toBeNull();
});

it('takes any name with an empty catalog, and does not open for a name already there', async () => {
  await render(<Harness catalog={[]} />);
  await type('Testflix');
  expect(onType).toHaveBeenCalledWith('Testflix');
  expect(screen.queryByRole('radio')).toBeNull();
  await screen.unmount();
  await render(<Harness name="Test" />);
  expect(screen.queryByRole('radio')).toBeNull();
});

it('speaks French', async () => {
  await i18n.changeLanguage('fr-CA');
  await render(<Harness />);
  expect(screen.getByPlaceholderText('Chercher ou entrer un nom')).toBeTruthy();
  await type('testf');
  expect(screen.getByText('1 résultat')).toBeTruthy();
  expect(screen.getByRole('radio', { name: 'Garder le nom entré' })).toBeTruthy();
});
