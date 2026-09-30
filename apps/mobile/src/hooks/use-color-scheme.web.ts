import { useSyncExternalStore } from 'react';
import { useColorScheme as useRNColorScheme } from 'react-native';

const noSubscription = () => () => {};

/**
 * To support static rendering, this value needs to be re-calculated on the client side for web:
 * 'light' in the pre-rendered HTML, the real scheme once hydrated.
 */
export function useColorScheme() {
  const hydrated = useSyncExternalStore(noSubscription, () => true, () => false);
  const colorScheme = useRNColorScheme();
  return hydrated ? colorScheme : 'light';
}
