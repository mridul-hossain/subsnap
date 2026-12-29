import { QueryClientProvider } from '@tanstack/react-query';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { useColorScheme } from 'react-native';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import { initI18n } from '@/i18n';
import { refreshCatalogAtLaunch } from '@/state/db/catalog';
import { queryClient } from '@/state/query';
import { startAuthSync } from '@/state/supabase';

SplashScreen.preventAutoHideAsync();
initI18n();

// Keeps the tabs behind a modal opened by a deep link.
export const unstable_settings = { anchor: '(tabs)' };

export default function RootLayout() {
  const colorScheme = useColorScheme();
  useEffect(startAuthSync, []);
  // Opens and migrates the local database, then refreshes a stale catalog. Never rejects, runs once per launch.
  useEffect(() => void refreshCatalogAtLaunch(), []);
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
        <StatusBar style="auto" />
        <AnimatedSplashOverlay />
        <Stack>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        </Stack>
      </ThemeProvider>
    </QueryClientProvider>
  );
}
