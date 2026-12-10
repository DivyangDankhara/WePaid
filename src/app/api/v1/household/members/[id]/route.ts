// Next.js route file: transport wiring only. Logic lives in src/interface/http/controllers.
export { removeMember as DELETE } from "@/interface/http/controllers/household";
export { preflight as OPTIONS, methodNotAllowed as GET, methodNotAllowed as POST, methodNotAllowed as PATCH, methodNotAllowed as PUT } from "@/interface/http/handlers";
