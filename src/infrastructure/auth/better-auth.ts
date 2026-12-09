import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies, toNextJsHandler } from "better-auth/next-js";
import { bearer } from "better-auth/plugins";
import { accountRulesFor } from "@/infrastructure/auth/account-rules";
import { forNonBrowserClients } from "@/infrastructure/auth/non-browser-clients";
import { db, schema } from "@/infrastructure/db/client";

const list = (value: string | undefined) =>
  (value ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

const trustedOrigins = list(process.env.TRUSTED_ORIGINS);

/**
 * The address people open (its origin is trusted for sign-in). BETTER_AUTH_URL wins. On Vercel it
 * defaults to the project's production domain: the custom domain once one is added, otherwise
 * <project>.vercel.app (VERCEL_PROJECT_PRODUCTION_URL, which has no scheme).
 */
const baseURL =
  process.env.BETTER_AUTH_URL ??
  (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : undefined);

/**
 * Sign-in throttling is keyed by client IP. Better Auth reads it from
 * `x-forwarded-for` and, unless proxies are listed, trusts only a single-hop
 * value (Next.js fills it from the socket when a request arrives without one).
 * Behind a proxy chain (CDN → nginx → app) every request carries two or more
 * hops, resolves to "no IP" and lands in one shared bucket — so list them:
 *   AUTH_TRUSTED_PROXIES=10.0.0.5,172.18.0.0/16       (addresses of *your* proxies)
 *   AUTH_IP_HEADERS=cf-connecting-ip,x-forwarded-for   (headers your proxy overwrites)
 * Exposed directly with no proxy, a client can put anything in x-forwarded-for,
 * so run it behind a reverse proxy that overwrites the header.
 */
const ipAddressHeaders = list(process.env.AUTH_IP_HEADERS);
const trustedProxies = list(process.env.AUTH_TRUSTED_PROXIES);

/** On in production (Better Auth's default); AUTH_RATE_LIMIT=on|off overrides it. */
const rateLimitEnabled = process.env.AUTH_RATE_LIMIT
  ? process.env.AUTH_RATE_LIMIT !== "off"
  : process.env.NODE_ENV === "production";

export const auth = betterAuth({
  appName: "WePaid",
  baseURL,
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
    // A year, renewed on use: once a day of use, the session and its cookie start a fresh year, so a
    // home-screen app only asks to sign in after a year unopened (or after sign-out / a password
    // change). The cookie is renewed by GET /api/auth/get-session, which the app shell calls whenever
    // the app opens or comes back (components/app/app-lifecycle.tsx); pages read the session on the
    // server, where the cookie cannot be rewritten.
    expiresIn: 60 * 60 * 24 * 365,
    updateAge: 60 * 60 * 24,
    // No cookie cache: every request reads the session row, so signing out, "sign out other
    // devices" and a password change take effect at once. The cache let a signed-out cookie keep
    // working for its whole lifetime (it was 5 minutes) and copied the user into a second cookie.
    // What it saves is one indexed read on the local SQLite file.
    cookieCache: { enabled: false },
  },
  // Name and password rules on sign-up, update-user and change-password (./account-rules).
  hooks: { before: accountRulesFor(rateLimitEnabled) },
  // Endpoints the app never uses. verify-password would answer "right/wrong" per guess to anyone
  // holding a session, under only the generous default rate limit.
  disabledPaths: ["/verify-password"],
  rateLimit: {
    enabled: rateLimitEnabled,
    // In the rate_limit table, not memory: on Vercel every request may hit a different instance,
    // and a per-instance counter would let a password guesser spread tries across them.
    storage: "database",
    // Per client IP and path. Everything else keeps Better Auth's default of 100 per 10 s.
    customRules: {
      // Password guessing: 10 tries a minute is plenty for a person and slow for a script.
      "/sign-in/*": { window: 60, max: 10 },
      // A whole family signing up from one home connection fits; a spam run does not.
      "/sign-up/*": { window: 10 * 60, max: 10 },
      "/change-password": { window: 60, max: 5 },
      "/update-user": { window: 60, max: 20 },
    },
  },
  advanced: {
    // Better Auth turns its origin/CSRF checks off when NODE_ENV=test. Keep them on so the
    // tests see what production does.
    disableOriginCheck: false,
    ipAddress: {
      ...(ipAddressHeaders.length ? { ipAddressHeaders } : {}),
      ...(trustedProxies.length ? { trustedProxies } : {}),
    },
  },
  plugins: [
    // Native/mobile clients: sign-in responds with a `set-auth-token` header (`<token>.<signature>`);
    // send it back as `Authorization: Bearer <token>` on every request. The signature is required,
    // so a raw token from the session table (a backup, a leaked copy) is not a credential.
    bearer({ requireSignature: true }),
    // Must stay last: lets server actions set auth cookies for the web UI.
    nextCookies(),
  ],
});

export type Session = typeof auth.$Infer.Session;

const handlers = toNextJsHandler(auth);

/** The Next.js route handlers for /api/auth/*. Scripts using `fetch` can sign in without an Origin (./non-browser-clients). */
export const authRoute = {
  GET: handlers.GET,
  POST: async (req: Request) => handlers.POST(await forNonBrowserClients(req)),
};
