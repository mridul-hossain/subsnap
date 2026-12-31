import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { createRef, useState, type Ref } from 'react';
import { AccessibilityInfo, Platform, type TextInputInstance } from 'react-native';

import { ServicePicker } from '@/components/subscription-form/service-picker';
import i18n, { initI18n } from '@/i18n';

const services = [
  { id: 'flix', name: 'Testflix', regions: ['CA', 'US'] },
  { id: 'gym', name: 'Test Gym', regions: ['US'] },
];
const onPick = jest.fn();
const onType = jest.fn();

/** Keeps the values the way the form does. */
function Harness({
  catalog = services,
  name = '',
  inputRef,
}: {
  catalog?: typeof services;
  name?: string;
  inputRef?: Ref<TextInputInstance>;
}) {
  const [value, setValue] = useState({ serviceId: null as string | null, customName: name });
  return (
    <ServicePicker
      ref={inputRef}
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
const os = Platform.OS;
afterEach(async () => {
  Platform.OS = os;
  jest.restoreAllMocks();
  await i18n.changeLanguage('en-CA');
});

const type = (text: string) => fireEvent.changeText(screen.getByLabelText('Service'), text);

it('suggests services from 2 letters and picks one', async () => {
  await render(<Harness />);
  await type('t');
  expect(screen.queryByRole('button')).toBeNull();
  await type('te');
  expect(screen.getByText('2 matches')).toBeTruthy();
  const suggestion = screen.getByRole('button', { name: 'Testflix' });
  expect(suggestion.props.accessibilityState?.checked).toBeUndefined();
  expect(screen.queryByRole('radio')).toBeNull();
  await fireEvent.press(suggestion);
  expect(onPick).toHaveBeenCalledWith('flix');
  expect(screen.getByLabelText('Service')).toHaveProp('value', 'Testflix');
  expect(screen.getByText('Testflix selected.')).toBeTruthy();
  expect(screen.queryByRole('button')).toBeNull();

  // Typing again starts a new search.
  await type('test g');
  expect(screen.getByText('1 match')).toBeTruthy();
  expect(screen.queryByText('Testflix selected.')).toBeNull();
});

it('keeps a typed name and closes the suggestions', async () => {
  await render(<Harness />);
  await type('Test');
  await fireEvent.press(screen.getByRole('button', { name: 'Keep the name I typed' }));
  expect(onPick).not.toHaveBeenCalled();
  expect(screen.getByLabelText('Service')).toHaveProp('value', 'Test');
  expect(screen.queryByRole('button')).toBeNull();
  expect(screen.getByText('Using the name you typed.')).toBeTruthy();
  await type('Tes');
  expect(screen.queryByText('Using the name you typed.')).toBeNull();
});

it('takes any name with an empty catalog, and does not open for a name already there', async () => {
  await render(<Harness catalog={[]} />);
  await type('Testflix');
  expect(onType).toHaveBeenCalledWith('Testflix');
  expect(screen.queryByRole('button')).toBeNull();
  await screen.unmount();
  await render(<Harness name="Test" />);
  expect(screen.queryByRole('button')).toBeNull();
});

it('says when nothing matches, from 2 letters', async () => {
  const none = 'No matches. You can keep this name.';
  await render(<Harness />);
  for (const short of ['x', ' x. ']) {
    await type(short);
    expect(screen.queryByText(none)).toBeNull();
  }
  for (const name of ['xy', '猫カフェ']) {
    await type(name);
    expect(screen.getByText(none)).toBeTruthy();
  }
  await type('');
  expect(screen.queryByText(none)).toBeNull();
});

describe('screen-reader focus after the list closes', () => {
  const longEnough = () => act(() => new Promise((done) => setTimeout(done, 300)));
  const spyOnFocus = () =>
    jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent').mockReturnValue();
  const choose = (name: string) => fireEvent.press(screen.getByRole('button', { name }));
  beforeEach(() => {
    Platform.OS = 'android';
  });

  it.each(['Testflix', 'Keep the name I typed'])('%s: back to the input, once', async (name) => {
    const send = spyOnFocus();
    const ref = createRef<TextInputInstance>();
    await render(<Harness inputRef={ref} />);
    const focus = jest.spyOn(ref.current!, 'focus');
    await type('test');
    await longEnough();
    expect(send).not.toHaveBeenCalled(); // typing alone
    await choose(name);
    expect(screen.queryByRole('button')).toBeNull();
    // Only the count: printing the input on every try is slow.
    await waitFor(() => expect(send).toHaveBeenCalledTimes(1));
    const [target, event] = send.mock.lastCall!;
    expect(target === ref.current && target !== null).toBe(true); // the forwarded ref is the input
    expect(event).toBe('viewHoverEnter');
    expect(focus).not.toHaveBeenCalled(); // no keyboard
    await longEnough();
    expect(send).toHaveBeenCalledTimes(1);
  });

  it.each(['unmounting', 'typing again'])('%s before the delay ends sends none', async (how) => {
    const send = spyOnFocus();
    await render(<Harness />);
    await type('test');
    await choose('Testflix');
    if (how === 'unmounting') await screen.unmount();
    else await type('testf');
    await longEnough();
    expect(send).not.toHaveBeenCalled();
  });
});

it('speaks French', async () => {
  await i18n.changeLanguage('fr-CA');
  await render(<Harness />);
  expect(screen.getByPlaceholderText('Entrez un nom')).toBeTruthy();
  await type('testf');
  expect(screen.getByText('1 résultat')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Garder le nom entré' })).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Testflix' }));
  expect(screen.getByText('Service sélectionné : Testflix')).toBeTruthy();
});
