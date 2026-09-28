// Next.js route file: transport wiring only. Any /api/v1 path no other route matches gets a JSON 404.
export { apiNotFound as GET, apiNotFound as POST, apiNotFound as PUT, apiNotFound as PATCH, apiNotFound as DELETE } from "@/interface/http/handlers";
export { preflight as OPTIONS } from "@/interface/http/handlers";
