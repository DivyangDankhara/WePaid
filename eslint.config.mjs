import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

/**
 * Clean-architecture dependency rule, enforced by the linter.
 * Inner layers must not import outer ones:
 *   domain → (nothing)
 *   application → domain
 *   infrastructure → application, domain
 *   interface → application, domain, infrastructure (composition only)
 *   ui/web → interface, application (dto, validation), domain, ui/web          ← allowlist
 *   ui/mobile → domain, application (dto, validation), its own files — nothing else at all  ← allowlist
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
    files: ["src/domain/**"],
    rules: forbid(
      [["@/application/*", "@/infrastructure/*", "@/interface/*", "@/ui/*", "@/app/*", "next", "next/*", "react", "react-dom", "drizzle-orm", "drizzle-orm/*", "better-auth", "better-auth/*"]],
      "domain must stay pure: no application/infrastructure/UI/framework imports",
    ),
  },
  {
    files: ["src/application/**"],
    rules: forbid(
      [["@/infrastructure/*", "@/interface/*", "@/ui/*", "@/app/*", "next", "next/*", "react", "react-dom", "drizzle-orm", "drizzle-orm/*", "better-auth", "better-auth/*", "server-only"]],
      "application depends only on domain and its own ports — implementations live in infrastructure",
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
        regex: "^@/(?!interface/|domain/|ui/web/|application/(?:dto|validation)$)",
        message:
          "web UI may import only @/interface/* (app facade, session, actions), @/application/dto, @/application/validation, @/domain/* and @/ui/web/*",
      },
      // (better-auth/react is fine: ui/web/lib/auth-client is the browser's sign-in client.)
      { group: ["drizzle-orm", "drizzle-orm/*"], message: "web UI never talks to the database directly — go through @/interface" },
      noParentPaths,
    ),
  },
  {
    files: ["src/ui/mobile/**"],
    rules: restrict(
      {
        // Everything except its own files (./…), @/domain/* and @/application/{dto,validation} — npm packages included.
        regex: "^(?!\\./|@/domain/|@/application/(?:dto|validation)$)",
        message:
          "mobile UI is a pure client of the HTTP API: it may import only @/domain/*, @/application/dto, @/application/validation and its own files",
      },
      noParentPaths,
    ),
  },
  {
    files: ["src/app/**"],
    rules: appRule(APP_ALLOWED, APP_MESSAGE),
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
  globalIgnores([".next/**", "out/**", "build/**", "next-env.d.ts"]),
]);

export default eslintConfig;
