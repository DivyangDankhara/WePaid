import { QueryClientProvider } from '@tanstack/react-query';
import * as Linking from 'expo-linking';
import { DarkTheme, DefaultTheme, router, Stack, ThemeProvider, type Href } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';

import { HeaderTextButton } from '@/components/back-button';

import { useColorScheme } from '@/hooks/use-color-scheme';
import { useTheme } from '@/hooks/use-theme';
import { queryClient } from '@/lib/query-client';
import { SessionProvider, useSession } from '@/lib/session';

SplashScreen.preventAutoHideAsync();

/** Routes a link may not be sent back to once /me has answered: they are the guards' own. */
const ENTRY_ROUTES = new Set(['', 'welcome', 'sign-in', 'sign-up', 'offline', 'onboarding']);

/** The page the app was opened on (a deep link, or a reload on the web), as a path to return to. */
async function initialPath(): Promise<string | null> {
  const url = await Linking.getInitialURL().catch(() => null);
  if (!url) return null;
  const { path, queryParams } = Linking.parse(url);
  const clean = (path ?? '').replace(/^\/+|\/+$/g, '');
  if (ENTRY_ROUTES.has(clean)) return null;
  const query = Object.entries(queryParams ?? {})
    .filter((e): e is [string, string] => typeof e[1] === 'string')
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join('&');
  return `/${clean}${query ? `?${query}` : ''}`;
}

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

  // While /me is loading only the signed-out screens are open, so a deep link (or a reload on the
  // web) lands on Welcome and then Home. Remember where it pointed, and go there once signed in.
  const pending = useRef<Promise<string | null> | null>(null);
  pending.current ??= initialPath();
  useEffect(() => {
    if (status !== 'ready' || !pending.current) return;
    const path = pending.current;
    pending.current = Promise.resolve(null);
    void path.then((p) => {
      if (p) router.navigate(p as Href);
    });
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
          <Stack.Screen name="(tabs)" options={{ title: 'Home' }} />
          <Stack.Screen
            name="expense/new"
            options={{ presentation: 'modal', headerShown: true, title: 'Add expense', headerLeft: () => <HeaderTextButton title="Cancel" /> }}
          />
          <Stack.Screen name="expense/[id]" options={{ headerShown: true, title: 'Expense', headerBackTitle: 'Back' }} />
          <Stack.Screen
            name="item/new"
            options={{ presentation: 'modal', headerShown: true, title: 'New item', headerLeft: () => <HeaderTextButton title="Cancel" /> }}
          />
        </Stack.Protected>
      </Stack>
      {/* The web has no splash screen: cover the signed-out screens until /me answers, so nobody signed in sees Welcome first. */}
      {status === 'loading' ? <View style={[StyleSheet.absoluteFill, { backgroundColor: theme.background }]} /> : null}
      <StatusBar style="auto" />
    </ThemeProvider>
  );
}
