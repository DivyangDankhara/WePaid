import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { ApiClientError, createApi, type TokenStore } from '@wepaid/core/api/client';

const KEY = 'wepaid.session';

/**
 * The bearer token lives in the Keychain (iOS) / Keystore (Android). The web build is only a
 * development preview, so it uses localStorage.
 */
const tokens: TokenStore =
  Platform.OS === 'web'
    ? {
        get: () => globalThis.localStorage?.getItem(KEY) ?? null,
        set: (t) => (t ? localStorage.setItem(KEY, t) : localStorage.removeItem(KEY)),
      }
    : {
        get: () => SecureStore.getItemAsync(KEY),
        set: (t) => (t ? SecureStore.setItemAsync(KEY, t) : SecureStore.deleteItemAsync(KEY)),
      };

/** The web app's port when it runs on your computer (`npm run dev` at the repo root). */
const DEV_SERVER_PORT = 3000;

/**
 * Where the WePaid server is. `EXPO_PUBLIC_API_URL` (apps/mobile/.env.local) always wins. Without it,
 * a development build talks to the web app on the computer that is running Metro: in the browser that
 * is this page's host; on a phone in Expo Go it is the computer's Wi-Fi address, which Expo passes
 * along as `hostUri` (e.g. "192.168.1.20:8081"). So `npm run dev` + `npx expo start` needs no setup.
 */
export function serverUrl(): string {
  const configured = process.env.EXPO_PUBLIC_API_URL?.trim();
  if (configured) return configured;
  if (__DEV__) {
    if (Platform.OS === 'web') {
      // No window while Expo pre-renders the page on the server; nothing is fetched there anyway.
      const host = typeof window === 'undefined' ? 'localhost' : window.location.hostname;
      return `http://${host}:${DEV_SERVER_PORT}`;
    }
    const host = Constants.expoConfig?.hostUri?.split(':')[0];
    if (host) return `http://${host}:${DEV_SERVER_PORT}`;
  }
  throw new Error('EXPO_PUBLIC_API_URL is not set. Copy apps/mobile/.env.example to .env.local and point it at the WePaid server.');
}

export const api = createApi({ baseUrl: serverUrl(), tokens });
export { tokens };

/** A sentence to show for any failure: the server's own message, or a plain one. */
export function messageFor(error: unknown): string {
  if (error instanceof ApiClientError) {
    if (error.status === 429) return 'Too many tries. Wait a minute and try again.';
    return error.message;
  }
  return 'Something went wrong. Try again.';
}

/** Field errors from a 400, keyed by input name. */
export function fieldErrorsOf(error: unknown): Record<string, string | undefined> {
  if (!(error instanceof ApiClientError)) return {};
  return Object.fromEntries(Object.entries(error.fieldErrors).map(([k, v]) => [k, v[0]]));
}
