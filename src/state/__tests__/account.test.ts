import { useAccount } from '../account';

it('starts in local-only mode, so the app works without an account', () => {
  expect(useAccount.getState().mode).toBe('local');
});
