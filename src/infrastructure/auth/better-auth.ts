import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { bearer } from "better-auth/plugins";
import { db, schema } from "@/infrastructure/db/client";

const trustedOrigins = (process.env.TRUSTED_ORIGINS ?? "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

export const auth = betterAuth({
  appName: "Sharehold",
  baseURL: process.env.BETTER_AUTH_URL,
  secret: process.env.BETTER_AUTH_SECRET,
  trustedOrigins,
  database: drizzleAdapter(db, { provider: "sqlite", schema }),
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    // A household app: no mail server, so no verification emails.
    requireEmailVerification: false,
  },
  session: {
    expiresIn: 60 * 60 * 24 * 90, // 90 days — it's a phone app you rarely re-open cold
    updateAge: 60 * 60 * 24,
    cookieCache: { enabled: true, maxAge: 5 * 60 },
  },
  plugins: [
    // Native/mobile clients: sign-in responds with a `set-auth-token` header;
    // send it back as `Authorization: Bearer <token>` on every request.
    bearer(),
    // Must stay last: lets server actions set auth cookies for the web UI.
    nextCookies(),
  ],
});

export type Session = typeof auth.$Infer.Session;
