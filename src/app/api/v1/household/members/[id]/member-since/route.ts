// Next.js route file: transport wiring only. Logic lives in src/interface/http/controllers.
export { setMemberSince as PATCH } from "@/interface/http/controllers/household";
export { preflight as OPTIONS, methodNotAllowed as GET, methodNotAllowed as POST, methodNotAllowed as PUT, methodNotAllowed as DELETE } from "@/interface/http/handlers";
