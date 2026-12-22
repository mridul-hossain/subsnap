import { fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import { AccountCard } from '@/components/account-card';
import i18n, { initI18n } from '@/i18n';
import { useAccount } from '@/state/account';
import { deleteAccount, requestCode, signOut, verifyCode } from '@/state/sign-in';

// A configured project, with the network calls replaced so the flow can be driven step by step.
jest.mock('@/state/supabase', () => ({ supabase: {} }));
jest.mock('@/state/sign-in', () => ({
  ...jest.requireActual('@/state/sign-in'),
  requestCode: jest.fn(async () => null),
  verifyCode: jest.fn(async () => null),
  signOut: jest.fn(async () => null),
  deleteAccount: jest.fn(async () => null),
}));

beforeAll(async () => {
  await initI18n('en-CA');
  await i18n.changeLanguage('en-CA');
});
beforeEach(() => {
  jest.clearAllMocks();
  useAccount.setState({ mode: 'local', email: null });
});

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
  await press('Sign in');
  expect(verifyCode).toHaveBeenCalledWith(' a@example.ca ', '123456');
});

it('shows a translated error when the code is wrong', async () => {
  jest.mocked(verifyCode).mockResolvedValueOnce('badCode');
  await render(<AccountCard />);
  await fireEvent.changeText(screen.getByLabelText('Email'), 'a@example.ca');
  await press('Email me a code');
  await fireEvent.changeText(screen.getByLabelText('6-digit code'), '000000');
  await press('Sign in');
  expect(screen.getByRole('alert')).toHaveTextContent(/wrong or has expired/);
});

it('shows the signed-in email and signs out', async () => {
  useAccount.setState({ mode: 'signedIn', email: 'a@example.ca' });
  await render(<AccountCard />);
  expect(screen.getByText('Signed in as a@example.ca.')).toBeTruthy();
  await press('Sign out');
  expect(signOut).toHaveBeenCalled();
});

it('deletes the account only after one confirmation, and Cancel keeps it', async () => {
  useAccount.setState({ mode: 'signedIn', email: 'a@example.ca' });
  await render(<AccountCard />);
  await press('Delete account');
  expect(screen.getByRole('header', { name: 'Delete your account?' })).toBeTruthy();
  await press('Cancel');
  expect(screen.queryByRole('header', { name: 'Delete your account?' })).toBeNull();
  expect(deleteAccount).not.toHaveBeenCalled();

  const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
  await press('Delete account');
  await press('Delete');
  expect(deleteAccount).toHaveBeenCalledTimes(1);
  expect(announce).toHaveBeenCalledWith('Your account was deleted.');
});
