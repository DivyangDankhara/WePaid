import type { NextConfig } from "next";

/**
 * Sent with every response: pages, API and static files. Nothing here depends on
 * the request, so it is plain config rather than a proxy.
 *
 * - No framing at all (`frame-ancestors 'none'` + `X-Frame-Options` for old
 *   browsers): a money app must not be clickjacked inside another site.
 * - The CSP only restricts what needs no nonce: where the page may be framed,
 *   where forms may post, `<base>` and plugins. Scripts and styles are left to
 *   the defaults, since Next's inline bootstrap scripts would need a per-request
 *   nonce (node_modules/next/dist/docs/app/guides/content-security-policy.md).
 * - HSTS is left to whatever terminates TLS (Vercel sets it; on a LAN over
 *   plain HTTP browsers ignore it anyway).
 */
const securityHeaders = [
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'; form-action 'self'; base-uri 'self'; object-src 'none'" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
];

const nextConfig: NextConfig = {
  // Self-contained server bundle, only for the Docker image (its Dockerfile sets NEXT_OUTPUT). Elsewhere
  // `npm start` is `next start`, which doesn't support standalone output; Vercel doesn't use it either.
  output: process.env.NEXT_OUTPUT === "standalone" ? "standalone" : undefined,
  // libsql ships a native binary; keep it out of the bundler.
  // The shared business logic ships as TypeScript source.
  transpilePackages: ["@wepaid/core"],
  serverExternalPackages: ["@libsql/client", "libsql"],
  // Don't advertise the framework and version.
  poweredByHeader: false,
  experimental: {
    // The proxy (src/proxy.ts) buffers request bodies; 10 MB by default. The API refuses anything
    // over 64 KB (readJson), so buffering more than this only costs memory.
    proxyClientMaxBodySize: "128kb",
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
