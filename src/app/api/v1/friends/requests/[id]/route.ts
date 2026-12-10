// Next.js route file: transport wiring only. Logic lives in src/interface/http/controllers.
export { respondToRequest as POST, removeFriend as DELETE } from "@/interface/http/controllers/friends";
export { preflight as OPTIONS, methodNotAllowed as GET, methodNotAllowed as PATCH, methodNotAllowed as PUT } from "@/interface/http/handlers";
