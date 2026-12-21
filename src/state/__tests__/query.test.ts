import { focusManager } from '@tanstack/react-query';
import { AppState, type AppStateStatus } from 'react-native';

import { listenToAppState, queryClient } from '../query';

it('marks queries focused only while the app is in the foreground', () => {
  let emit: (s: AppStateStatus) => void = () => {};
  const remove = jest.fn();
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, cb) => {
    emit = cb;
    return { remove };
  });

  const stop = listenToAppState((focused) => focusManager.setFocused(focused));
  emit('background');
  expect(focusManager.isFocused()).toBe(false);
  emit('active');
  expect(focusManager.isFocused()).toBe(true);

  stop?.();
  expect(remove).toHaveBeenCalled();
});

it('exposes one shared client for the app', () => {
  expect(queryClient.getQueryCache().getAll()).toEqual([]);
});
