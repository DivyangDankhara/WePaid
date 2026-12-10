import { notFound } from "next/navigation";

/**
 * Await a lookup by id and turn "no such thing" into Next's real 404 page (and status), instead of
 * the error page with "Something went wrong" over a 200. The use cases throw an ApiError with
 * status 404 for an unknown or deleted id, and 400 for an id that isn't one; everything else is a
 * real failure and propagates.
 */
export async function orNotFound<T>(lookup: Promise<T>): Promise<T> {
  try {
    return await lookup;
  } catch (error) {
    const status = (error as { status?: unknown } | null)?.status;
    if (status === 404 || status === 400) notFound();
    throw error;
  }
}
