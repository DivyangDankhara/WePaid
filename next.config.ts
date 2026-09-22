import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Self-contained server bundle for the Docker image.
  output: "standalone",
  // libsql ships a native binary; keep it out of the bundler.
  serverExternalPackages: ["@libsql/client", "libsql"],
};

export default nextConfig;
