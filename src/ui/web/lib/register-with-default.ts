import type { FieldValues, Path, UseFormReturn } from "react-hook-form";

/**
 * `form.register(name)` plus the field's default as `defaultValue`, so the saved value is in the
 * server-rendered HTML. With `register` alone an edit form shows empty fields until hydration,
 * and anything typed before then is overwritten when react-hook-form writes the default in.
 */
export function registerWithDefault<T extends FieldValues>(form: UseFormReturn<T>, name: Path<T>) {
  const value = name.split(".").reduce<unknown>((v, key) => (v as Record<string, unknown> | undefined)?.[key], form.formState.defaultValues);
  return { ...form.register(name), defaultValue: value == null ? undefined : String(value) };
}
