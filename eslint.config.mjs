import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

/**
 * Clean-architecture dependency rule, enforced by the linter.
 * domain, application and the API client live in packages/core (@wepaid/core),
 * shared by the web and mobile apps. Inner layers must not import outer ones:
 *   core/domain → (nothing)
 *   core/application → domain
 *   core/api (typed /api/v1 client) → domain, application (dto, validation), its own files
 *   infrastructure → application, domain
 *   interface → application, domain, infrastructure (composition only)
 *   ui/web → interface, application (dto, validation), domain, ui/web          ← allowlist
 *   app (Next.js routes) → ui/web/screens, interface/http                        ← allowlist
 *     (+ the /api/auth route → infrastructure/auth/better-auth, Better Auth's own handler)
 *
 * Denylists name what is forbidden; the outer layers use allowlists instead, so
 * a new module (a port, an error helper, a use case) is out of reach until
 * someone decides it should be in. Anything outside the current folder goes
 * through the @/ alias — a "../../" path would slip past these rules.
 */
const forbid = (patterns, message) => ({
  "no-restricted-imports": ["error", { patterns: patterns.map((group) => ({ group, message })) }],
});

/** A regex over the import source; `message` explains the rule. */
const restrict = (...patterns) => ({ "no-restricted-imports": ["error", { patterns }] });

const noParentPaths = {
  regex: "^\\.\\./",
  message: "reach other folders through the @/ alias, so the layer rules can see the import",
};

const appRule = (allowed, message) =>
  restrict({ regex: `^@/(?!${allowed.join("|")})`, message }, noParentPaths);

const APP_ALLOWED = ["ui/web/screens/", "interface/http/"];
const APP_MESSAGE =
  "Next.js route files only wire transports: re-export from @/ui/web/screens or @/interface/http (controllers, handlers)";

const layerRules = [
  {
    files: ["packages/core/src/domain/**"],
    rules: forbid(
      [["@/*", "@wepaid/core/application/*", "@wepaid/core/api/*", "next", "next/*", "react", "react-dom", "drizzle-orm", "drizzle-orm/*", "better-auth", "better-auth/*"]],
      "domain must stay pure: no application, API client, web-app or framework imports",
    ),
  },
  {
    files: ["packages/core/src/application/**"],
    rules: forbid(
      [["@/*", "@wepaid/core/api/*", "next", "next/*", "react", "react-dom", "drizzle-orm", "drizzle-orm/*", "better-auth", "better-auth/*", "server-only"]],
      "application depends only on domain and its own ports — implementations live in the web app's infrastructure",
    ),
  },
  {
    files: ["packages/core/src/api/**"],
    rules: restrict(
      {
        // Its own files, @wepaid/core/domain/* and @wepaid/core/application/{dto,validation} — nothing else, npm packages included.
        regex: "^(?!\\./|@wepaid/core/domain/|@wepaid/core/application/(?:dto|validation)$)",
        message:
          "the API client is a pure HTTP client: it may import only @wepaid/core/domain/*, @wepaid/core/application/dto, @wepaid/core/application/validation and its own files",
      },
      noParentPaths,
    ),
  },
  {
    files: ["src/infrastructure/**"],
    rules: forbid([["@/interface/*", "@/ui/*", "@/app/*"]], "infrastructure must not depend on interface or UI layers"),
  },
  {
    files: ["src/interface/**"],
    rules: forbid(
      [["@/ui/*", "@/app/*", "@/infrastructure/repositories/*", "@/infrastructure/db/*", "@/infrastructure/auth/*"]],
      "interface adapters reach infrastructure only through the composition root (@/infrastructure/container) and never depend on UI",
    ),
  },
  {
    files: ["src/ui/web/**"],
    rules: restrict(
      {
        regex: "^@/(?!interface/|ui/web/)",
        message: "web UI may import only @/interface/* (app facade, session, actions) and @/ui/web/* from the app",
      },
      {
        regex: "^@wepaid/core/(?!domain/|application/(?:dto|validation)$)",
        message: "web UI may use @wepaid/core/domain/*, @wepaid/core/application/dto and @wepaid/core/application/validation — use cases go through @/interface",
      },
      // (better-auth/react is fine: ui/web/lib/auth-client is the browser's sign-in client.)
      { group: ["drizzle-orm", "drizzle-orm/*"], message: "web UI never talks to the database directly — go through @/interface" },
      noParentPaths,
    ),
  },
  {
    files: ["src/app/**"],
    rules: appRule(APP_ALLOWED, APP_MESSAGE),
  },
  {
    // The proxy runs before routing: Next.js and the header it sets, nothing that loads the app.
    files: ["src/proxy.ts"],
    rules: restrict(
      { regex: "^@/(?!interface/web/request-path$)", message: "the proxy may import only @/interface/web/request-path from the app" },
      { group: ["@wepaid/core/*", "drizzle-orm", "drizzle-orm/*", "better-auth", "better-auth/*"], message: "the proxy must not load the app, the database or auth" },
      noParentPaths,
    ),
  },
  {
    // Better Auth serves /api/auth/* itself; this one route mounts its handler.
    files: ["src/app/api/auth/**"],
    rules: appRule([...APP_ALLOWED, "infrastructure/auth/better-auth$"], APP_MESSAGE),
  },
];

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  ...layerRules,
  // Test files may reach anywhere.
  { files: ["**/*.test.ts", "**/*.test.tsx"], rules: { "no-restricted-imports": "off" } },
  // apps/mobile is its own Expo project with its own install and lint (docs/mobile.md).
  globalIgnores([".next/**", "out/**", "build/**", "next-env.d.ts", "apps/**"]),
]);

export default eslintConfig;
