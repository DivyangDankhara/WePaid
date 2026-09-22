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
 *   ui/web → interface, application (types), domain
 *   ui/mobile → domain, application (types) — no server code at all
 *   app (Next.js routes) → ui/web, interface
 */
const forbid = (patterns, message) => ({
  "no-restricted-imports": ["error", { patterns: patterns.map((group) => ({ group, message })) }],
});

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
    rules: forbid(
      [["@/infrastructure/*", "@/app/*", "drizzle-orm", "drizzle-orm/*", "@/application/use-cases/*"]],
      "web UI talks to the application through @/interface (app facade, session, actions) — never to infrastructure or use cases directly",
    ),
  },
  {
    files: ["src/ui/mobile/**"],
    rules: forbid(
      [["@/infrastructure/*", "@/interface/*", "@/app/*", "@/ui/web/*", "next", "next/*", "server-only", "drizzle-orm", "better-auth", "better-auth/*"]],
      "mobile UI is a pure client of the HTTP API: it may share domain code and application types only",
    ),
  },
  {
    files: ["src/app/**"],
    rules: forbid(
      [["@/infrastructure/repositories/*", "@/infrastructure/db/*", "@/application/use-cases/*"]],
      "Next.js route files only wire transports: re-export from @/ui/web/screens or @/interface/http/controllers",
    ),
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
