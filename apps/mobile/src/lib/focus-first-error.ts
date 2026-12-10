import type { RefObject } from 'react';
import type { TextInput } from 'react-native';

import { announce } from '@/lib/announce';

/**
 * After a failed submit: move to the first field (in form order) that has an error, and say its error,
 * so a screen-reader user hears what to fix instead of nothing.
 */
export function focusFirstError(fields: [name: string, ref: RefObject<TextInput | null>][], errors: Record<string, string | undefined>) {
  const first = fields.find(([name]) => errors[name]);
  if (first) first[1].current?.focus();
  // An error that is not on a text field (a choice such as the item) is still said.
  announce(first ? errors[first[0]] : Object.values(errors).find(Boolean));
}
