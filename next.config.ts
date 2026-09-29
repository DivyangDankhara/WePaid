import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Self-contained server bundle for the Docker image.
  output: "standalone",
  // libsql ships a native binary; keep it out of the bundler.
  // The shared business logic ships as TypeScript source.
  transpilePackages: ["@wepaid/core"],
  serverExternalPackages: ["@libsql/client", "libsql"],
};

export default nextConfig;
