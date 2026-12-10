/**
 * The item just added from the expense form's "New item" chip, handed back to the form when it is
 * shown again (expo-router's back() carries no result). Taken once, so it never leaks into a later form.
 */
let created: string | null = null;

export function rememberCreatedItem(id: string) {
  created = id;
}

export function takeCreatedItem(): string | null {
  const id = created;
  created = null;
  return id;
}
