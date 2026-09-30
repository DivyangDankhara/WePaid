import type { z } from 'zod';

export type FieldErrors = Record<string, string | undefined>;

/**
 * Run a shared schema from @wepaid/core before sending, so a mistake shows under its field at once
 * with the same wording the server would use. The server still validates everything.
 */
export function validate<S extends z.ZodType>(
  schema: S,
  values: unknown,
): { ok: true; data: z.output<S> } | { ok: false; errors: FieldErrors } {
  const result = schema.safeParse(values);
  if (result.success) return { ok: true, data: result.data };
  const flat = result.error.flatten((issue) => issue.message);
  return {
    ok: false,
    errors: Object.fromEntries(Object.entries(flat.fieldErrors).map(([k, v]) => [k, (v as string[] | undefined)?.[0]])),
  };
}
