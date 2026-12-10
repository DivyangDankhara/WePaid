import { QueryClientProvider } from '@tanstack/react-query';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';

import { useColorScheme } from '@/hooks/use-color-scheme';
import { useTheme } from '@/hooks/use-theme';
import { queryClient } from '@/lib/query-client';
import { SessionProvider, useSession } from '@/lib/session';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  return (
    <QueryClientProvider client={queryClient}>
      <SessionProvider>
        <Navigation />
      </SessionProvider>
    </QueryClientProvider>
  );
}

function Navigation() {
  const scheme = useColorScheme();
  const theme = useTheme();
  const { status } = useSession();
  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;

  // Keep the splash screen up until /me has said where to go.
  useEffect(() => {
    if (status !== 'loading') SplashScreen.hide();
  }, [status]);

  return (
    <ThemeProvider
      value={{
        ...base,
        colors: { ...base.colors, primary: theme.brandText, background: theme.background, card: theme.card, text: theme.foreground, border: theme.border },
      }}>
      <Stack screenOptions={{ headerShown: false, headerTintColor: theme.brandText, headerTitleStyle: { color: theme.foreground } }}>
        {/* While loading, the welcome screen sits under the splash screen. */}
        <Stack.Protected guard={status === 'signedOut' || status === 'loading'}>
          <Stack.Screen name="welcome" />
          <Stack.Screen name="sign-in" />
          <Stack.Screen name="sign-up" />
        </Stack.Protected>
        <Stack.Protected guard={status === 'offline'}>
          <Stack.Screen name="offline" />
        </Stack.Protected>
        <Stack.Protected guard={status === 'onboarding'}>
          <Stack.Screen name="onboarding" />
        </Stack.Protected>
        <Stack.Protected guard={status === 'ready'}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="expense/new" options={{ presentation: 'modal', headerShown: true, title: 'Add expense' }} />
          <Stack.Screen name="expense/[id]" options={{ headerShown: true, title: 'Expense', headerBackTitle: 'Back' }} />
          <Stack.Screen name="item/new" options={{ presentation: 'modal', headerShown: true, title: 'New item' }} />
        </Stack.Protected>
      </Stack>
      <StatusBar style="auto" />
    </ThemeProvider>
  );
}
