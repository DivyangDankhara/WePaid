// Next.js route file: transport wiring only. Logic lives in src/interface/http/controllers.
export { getGroup as GET, updateGroup as PATCH, deleteGroup as DELETE } from "@/interface/http/controllers/friends";
export { preflight as OPTIONS, methodNotAllowed as POST, methodNotAllowed as PUT } from "@/interface/http/handlers";
