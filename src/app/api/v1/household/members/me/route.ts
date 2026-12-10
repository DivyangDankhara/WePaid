// Next.js route file: transport wiring only. Logic lives in src/interface/http/controllers.
export { getMe as GET, updateMyProfile as PATCH } from "@/interface/http/controllers/household";
export { preflight as OPTIONS, methodNotAllowed as POST, methodNotAllowed as PUT, methodNotAllowed as DELETE } from "@/interface/http/handlers";
