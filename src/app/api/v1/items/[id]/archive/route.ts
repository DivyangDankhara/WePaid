// Next.js route file: transport wiring only. Logic lives in src/interface/http/controllers.
export { archiveItem as POST } from "@/interface/http/controllers/items";
export { preflight as OPTIONS, methodNotAllowed as GET, methodNotAllowed as PATCH, methodNotAllowed as PUT, methodNotAllowed as DELETE } from "@/interface/http/handlers";
