// Next has no public check for this, so it comes from the module `redirect()`
// itself uses. Kept in one place so an upgrade only touches this file.
import { isRedirectError } from "next/dist/client/components/redirect-error";

/**
 * A server action that ends in `redirect()` succeeded: on the client its
 * promise rejects with Next's redirect signal while the router navigates.
 * Use this to show the success toast instead of treating it as a failure.
 */
export const isActionRedirect = (error: unknown) => isRedirectError(error);
