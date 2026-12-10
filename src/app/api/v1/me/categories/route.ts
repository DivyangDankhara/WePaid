// Next.js route file: transport wiring only. Logic lives in src/interface/http/controllers.
export { listCategories as GET, createCategory as POST } from "@/interface/http/controllers/personal";
export { preflight as OPTIONS, methodNotAllowed as PATCH, methodNotAllowed as PUT, methodNotAllowed as DELETE } from "@/interface/http/handlers";
