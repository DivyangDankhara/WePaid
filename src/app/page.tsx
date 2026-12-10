// Next.js route file: routing only. The screen lives in src/ui/web/screens.
export { default, metadata } from "@/ui/web/screens/landing";
// Built once and served from the cache: nothing on the landing page depends on the visitor (signed-in
// visitors are sent to /home by src/proxy.ts). Route config must be a literal here, not re-exported.
export const dynamic = "force-static";
