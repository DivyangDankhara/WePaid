// Next.js route file: transport wiring only. Logic lives in src/interface/http/controllers.
export { getProfile as GET, updateProfile as PATCH } from "@/interface/http/controllers/personal";
export { preflight as OPTIONS, methodNotAllowed as POST, methodNotAllowed as PUT, methodNotAllowed as DELETE } from "@/interface/http/handlers";
