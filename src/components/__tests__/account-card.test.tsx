import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { isAvailableAsync } from 'expo-apple-authentication';
import { AccessibilityInfo, Platform } from 'react-native';

import { AccountCard } from '@/components/account-card';
import i18n, { initI18n } from '@/i18n';
import { useAccount } from '@/state/account';
import { deleteAccount, requestCode, signOut, verifyCode } from '@/state/sign-in';
import { signInWithApple, signInWithGoogle } from '@/state/social-sign-in';

// A configured project, with the network calls replaced so the flow can be driven step by step.
jest.mock('@/state/supabase', () => ({ supabase: {} }));
jest.mock('@/state/sign-in', () => ({
  ...jest.requireActual('@/state/sign-in'),
  requestCode: jest.fn(async () => null),
  verifyCode: jest.fn(async () => null),
  signOut: jest.fn(async () => null),
  deleteAccount: jest.fn(async () => null),
}));

let mockGoogleConfigured = true;
jest.mock('@/state/social-sign-in', () => ({
  get googleConfigured() {
    return mockGoogleConfigured;
  },
  signInWithApple: jest.fn(async () => null),
  signInWithGoogle: jest.fn(async () => null),
}));
jest.mock('expo-apple-authentication', () => {
  const { Pressable } = jest.requireActual('react-native');
  return {
    isAvailableAsync: jest.fn(async () => true),
    AppleAuthenticationButton: Pressable,
    AppleAuthenticationButtonType: { CONTINUE: 1 },
    AppleAuthenticationButtonStyle: { WHITE: 0, BLACK: 2 },
  };
});

beforeAll(async () => {
  await initI18n('en-CA');
  await i18n.changeLanguage('en-CA');
});
beforeEach(() => {
  jest.clearAllMocks();
  useAccount.setState({ mode: 'local', email: null });
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

// Focus returns only once the dialog has fully closed (a focus event sent during the fade-out is lost).
const waitForDialogToClose = () => act(() => jest.advanceTimersByTime(500));

const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }));

it('rejects a bad email without calling the server', async () => {
  await render(<AccountCard />);
  await fireEvent.changeText(screen.getByLabelText('Email'), 'not-an-email');
  await press('Email me a code');
  expect(requestCode).not.toHaveBeenCalled();
  expect(screen.getByText('Enter a valid email address.')).toBeTruthy();
});

it('emails a code, then signs in with it', async () => {
  await render(<AccountCard />);
  await fireEvent.changeText(screen.getByLabelText('Email'), ' a@example.ca ');
  await press('Email me a code');
  expect(requestCode).toHaveBeenCalledWith(' a@example.ca ');
  expect(screen.getByText(/sent a 6-digit code to a@example\.ca/)).toBeTruthy();

  const signIn = screen.getByRole('button', { name: 'Sign in' });
  expect(signIn.props.accessibilityState.disabled).toBe(true);
  await fireEvent.changeText(screen.getByLabelText('6-digit code'), '12-34 56');
  const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
  await press('Sign in');
  expect(verifyCode).toHaveBeenCalledWith(' a@example.ca ', '123456');
  // The card switches silently; screen-reader users hear it worked, as with Apple/Google.
  expect(announce).toHaveBeenCalledWith('Signed in.');
});

it('re-enables the buttons and shows an error when a sign-in call throws', async () => {
  jest.mocked(signInWithGoogle).mockRejectedValueOnce(new Error('native module crashed'));
  await render(<AccountCard />);
  const google = screen.getByRole('button', { name: 'Continue with Google' });
  await press('Continue with Google');
  expect(google.props.accessibilityState).toEqual({ busy: false, disabled: false });
  expect(screen.getByRole('alert')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Email me a code' }).props.accessibilityState).toEqual(
    expect.objectContaining({ disabled: false }),
  );
});

it('shows a translated error when the code is wrong', async () => {
  jest.mocked(verifyCode).mockResolvedValueOnce('badCode');
  await render(<AccountCard />);
  await fireEvent.changeText(screen.getByLabelText('Email'), 'a@example.ca');
  await press('Email me a code');
  await fireEvent.changeText(screen.getByLabelText('6-digit code'), '000000');
  const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
  await press('Sign in');
  expect(screen.getByRole('alert')).toHaveTextContent(/wrong or has expired/);
  // VoiceOver hears it too (the live region is Android-only).
  expect(announce).toHaveBeenCalledWith(expect.stringMatching(/wrong or has expired/));
});

it('offers Apple and Google when available, and starts each sign-in', async () => {
  await render(<AccountCard />);
  await fireEvent.changeText(screen.getByLabelText('Email'), 'a@example.ca');
  await press('Continue with Apple');
  expect(signInWithApple).toHaveBeenCalledTimes(1);
  const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
  await press('Continue with Google');
  expect(signInWithGoogle).toHaveBeenCalledTimes(1);
  // A cancelled Apple/Google sheet keeps what was typed and announces nothing.
  expect(screen.getByLabelText('Email')).toHaveDisplayValue('a@example.ca');
  expect(announce).not.toHaveBeenCalled();
});

it('announces a successful Google sign-in', async () => {
  jest.mocked(signInWithGoogle).mockImplementationOnce(async () => {
    useAccount.setState({ mode: 'signedIn', email: 'a@example.ca' }); // what the auth listener does
    return null;
  });
  const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
  await render(<AccountCard />);
  await press('Continue with Google');
  expect(announce).toHaveBeenCalledWith('Signed in.');
  expect(screen.getByText('Signed in as a@example.ca.')).toBeTruthy();
});

it('hides Apple when the device lacks it and Google when it is not configured', async () => {
  jest.mocked(isAvailableAsync).mockResolvedValueOnce(false);
  mockGoogleConfigured = false;
  await render(<AccountCard />);
  mockGoogleConfigured = true;
  expect(screen.getByRole('button', { name: 'Email me a code' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Continue with Apple' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Continue with Google' })).toBeNull();
});

it('shows the signed-in email and signs out', async () => {
  useAccount.setState({ mode: 'signedIn', email: 'a@example.ca' });
  await render(<AccountCard />);
  expect(screen.getByText('Signed in as a@example.ca.')).toBeTruthy();
  await press('Sign out');
  expect(signOut).toHaveBeenCalled();
});

it('deletes the account only after one confirmation, and Cancel keeps it', async () => {
  jest.useFakeTimers();
  useAccount.setState({ mode: 'signedIn', email: 'a@example.ca' });
  await render(<AccountCard />);
  await press('Delete account');
  expect(screen.getByRole('header', { name: 'Delete your account?' })).toBeTruthy();
  const focus = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent');
  await press('Cancel');
  expect(screen.queryByRole('header', { name: 'Delete your account?' })).toBeNull();
  expect(deleteAccount).not.toHaveBeenCalled();
  // Screen-reader focus goes back to the button that opened the dialog, after the dialog has gone.
  expect(focus).not.toHaveBeenCalled();
  await waitForDialogToClose();
  expect(focus).toHaveBeenCalledTimes(1);
  expect(focus).toHaveBeenCalledWith(expect.anything(), 'focus'); // VoiceOver (jest-expo defaults to iOS)

  const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
  await press('Delete account');
  await press('Delete');
  expect(deleteAccount).toHaveBeenCalledTimes(1);
  await waitForDialogToClose();
  expect(focus).toHaveBeenCalledTimes(1); // confirming does not refocus the button
  expect(announce).toHaveBeenCalledWith('Your account was deleted.');
});

it('disables the Google button while a sign-in is in progress', async () => {
  let finish: (failure: null) => void = () => undefined;
  jest
    .mocked(signInWithGoogle)
    .mockImplementationOnce(() => new Promise((resolve) => (finish = resolve)));
  await render(<AccountCard />);
  const google = screen.getByRole('button', { name: 'Continue with Google' });
  expect(google.props.accessibilityState).toEqual({ busy: false, disabled: false });
  await press('Continue with Google');
  expect(google.props.accessibilityState).toEqual({ busy: true, disabled: true });
  await press('Continue with Google'); // ignored while busy
  expect(signInWithGoogle).toHaveBeenCalledTimes(1);
  await act(async () => finish(null));
  expect(google.props.accessibilityState).toEqual({ busy: false, disabled: false });
});

it('shows and announces a Google failure instead of "Signed in."', async () => {
  jest.mocked(signInWithGoogle).mockResolvedValueOnce('offline');
  const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
  await render(<AccountCard />);
  await press('Continue with Google');
  expect(screen.getByRole('alert')).toBeTruthy();
  expect(announce).toHaveBeenCalledTimes(1);
  expect(announce).not.toHaveBeenCalledWith('Signed in.');
});

it('announces a successful Apple sign-in', async () => {
  jest.mocked(signInWithApple).mockImplementationOnce(async () => {
    useAccount.setState({ mode: 'signedIn', email: 'a@example.test' });
    return null;
  });
  const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
  await render(<AccountCard />);
  await press('Continue with Apple');
  expect(announce).toHaveBeenCalledWith('Signed in.');
});

it('returns focus to Delete account after Android Back closes the dialog', async () => {
  jest.useFakeTimers();
  jest.replaceProperty(Platform, 'OS', 'android');
  useAccount.setState({ mode: 'signedIn', email: 'a@example.test' });
  await render(<AccountCard />);
  await press('Delete account');
  const focus = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent');
  // Android Back calls the Modal's onRequestClose; fire it on the host Modal above the dialog title.
  let modal = screen.getByRole('header', { name: 'Delete your account?' });
  while (modal.type !== 'Modal' && modal.parent) modal = modal.parent;
  await fireEvent(modal, 'requestClose');
  expect(screen.queryByRole('header', { name: 'Delete your account?' })).toBeNull();
  expect(deleteAccount).not.toHaveBeenCalled();
  await waitForDialogToClose();
  expect(focus).toHaveBeenCalledTimes(1);
  // TalkBack ignores a plain 'focus' event; a hover enter moves its focus.
  expect(focus).toHaveBeenCalledWith(expect.anything(), 'viewHoverEnter');
});

it('sends the TalkBack hover enter, not focus, when Cancel closes the dialog on Android', async () => {
  jest.useFakeTimers();
  jest.replaceProperty(Platform, 'OS', 'android');
  useAccount.setState({ mode: 'signedIn', email: 'a@example.test' });
  await render(<AccountCard />);
  await press('Delete account');
  const focus = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent');
  await press('Cancel');
  await act(() => jest.advanceTimersByTime(499));
  expect(focus).not.toHaveBeenCalled();
  await act(() => jest.advanceTimersByTime(1));
  expect(focus).toHaveBeenCalledTimes(1);
  expect(focus).not.toHaveBeenCalledWith(expect.anything(), 'focus');
  expect(focus).toHaveBeenCalledWith(expect.anything(), 'viewHoverEnter');
});

describe('in French', () => {
  beforeAll(() => i18n.changeLanguage('fr-CA'));
  afterAll(() => i18n.changeLanguage('en-CA'));

  it('labels the Google button and announces success in French', async () => {
    jest.mocked(signInWithGoogle).mockImplementationOnce(async () => {
      useAccount.setState({ mode: 'signedIn', email: 'a@example.test' });
      return null;
    });
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    await render(<AccountCard />);
    expect(screen.getByText('Continuer avec Google')).toBeTruthy(); // visible text = spoken label
    await press('Continuer avec Google');
    expect(signInWithGoogle).toHaveBeenCalledTimes(1);
    expect(announce).toHaveBeenCalledWith('Connexion réussie.');
  });

  it('returns TalkBack focus to Supprimer le compte after Annuler and after Back', async () => {
    jest.useFakeTimers();
    jest.replaceProperty(Platform, 'OS', 'android');
    useAccount.setState({ mode: 'signedIn', email: 'a@example.test' });
    await render(<AccountCard />);
    const focus = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent');
    // The event must land on the French Delete account button, not on any other view.
    const onDeleteButton = expect.objectContaining({
      props: expect.objectContaining({ accessibilityLabel: 'Supprimer le compte' }),
    });

    await press('Supprimer le compte');
    expect(screen.getByRole('header', { name: 'Supprimer votre compte?' })).toBeTruthy();
    await press('Annuler');
    await waitForDialogToClose();
    expect(focus).toHaveBeenCalledTimes(1);
    expect(focus).toHaveBeenLastCalledWith(onDeleteButton, 'viewHoverEnter');

    await press('Supprimer le compte');
    let modal = screen.getByRole('header', { name: 'Supprimer votre compte?' });
    while (modal.type !== 'Modal' && modal.parent) modal = modal.parent;
    await fireEvent(modal, 'requestClose'); // Android Back
    expect(screen.queryByRole('header', { name: 'Supprimer votre compte?' })).toBeNull();
    await waitForDialogToClose();
    expect(focus).toHaveBeenCalledTimes(2);
    expect(focus).toHaveBeenLastCalledWith(onDeleteButton, 'viewHoverEnter');
    expect(deleteAccount).not.toHaveBeenCalled();
  });
});

it('reopening the dialog before the old one has closed keeps focus in the new dialog', async () => {
  jest.useFakeTimers();
  useAccount.setState({ mode: 'signedIn', email: 'a@example.test' });
  await render(<AccountCard />);
  await press('Delete account');
  const focus = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent');
  await press('Cancel');
  await act(() => jest.advanceTimersByTime(200));
  await press('Delete account');
  await waitForDialogToClose();
  // The pending refocus is dropped: it must not pull the screen reader out of the open dialog.
  expect(screen.getByRole('header', { name: 'Delete your account?' })).toBeTruthy();
  expect(focus).not.toHaveBeenCalled();
  await press('Cancel');
  await waitForDialogToClose();
  expect(focus).toHaveBeenCalledTimes(1);
  expect(deleteAccount).not.toHaveBeenCalled();
});

it('unmounting before the dialog has closed sends no focus event', async () => {
  jest.useFakeTimers();
  useAccount.setState({ mode: 'signedIn', email: 'a@example.ca' });
  const { unmount } = await render(<AccountCard />);
  await press('Delete account');
  const focus = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent');
  await press('Cancel');
  await unmount();
  await waitForDialogToClose();
  expect(focus).not.toHaveBeenCalled();
});
