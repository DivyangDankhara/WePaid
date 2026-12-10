/** Placeholders people copy without editing; the old .env.example value is one of them. */
const PLACEHOLDER_SECRETS = new Set(["change-me-to-a-long-random-string", "changeme", "secret"]);

/** What is wrong with the auth secret, or null. A copied, unedited config must not boot with a public secret. */
export function authSecretProblem(secret: string | undefined): { message: string; fatal: boolean } | null {
  if (!secret) return { message: "BETTER_AUTH_SECRET is not set", fatal: true };
  if (PLACEHOLDER_SECRETS.has(secret.trim())) return { message: "BETTER_AUTH_SECRET is still the example placeholder", fatal: true };
  // A warning only: refusing to start would take an already-running deployment down on its next deploy.
  if (secret.length < 32) return { message: "BETTER_AUTH_SECRET is shorter than 32 characters", fatal: false };
  return null;
}
