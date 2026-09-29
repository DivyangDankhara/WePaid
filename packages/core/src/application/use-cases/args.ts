import { badRequest } from "@wepaid/core/application/errors";

// Transports hand use cases whatever arrived: a server action's arguments are
// not type-checked over the wire, whatever its TypeScript signature says. These
// turn a wrong type into a 400 instead of a 500 (or a truthy string meaning yes).

/** An id argument: a non-empty string of sane length. */
export function idArg(value: unknown, what: string): string {
  if (typeof value !== "string" || value.length === 0 || value.length > 200) {
    throw badRequest(`That ${what.toLowerCase()} id is not valid`, { id: ["Must be an id"] });
  }
  return value;
}

/** A yes/no argument: only a real boolean, so "no" can't count as true. */
export function booleanArg(value: unknown, field: string): boolean {
  if (typeof value !== "boolean") throw badRequest(`${field} must be true or false`, { [field]: ["Must be true or false"] });
  return value;
}
