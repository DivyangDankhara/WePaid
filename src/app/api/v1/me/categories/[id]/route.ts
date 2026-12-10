// Next.js route file: transport wiring only. Logic lives in src/interface/http/controllers.
export { updateCategory as PATCH, deleteCategory as DELETE } from "@/interface/http/controllers/personal";
export { preflight as OPTIONS, methodNotAllowed as GET, methodNotAllowed as POST, methodNotAllowed as PUT } from "@/interface/http/handlers";
