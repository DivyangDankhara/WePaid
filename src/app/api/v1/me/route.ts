// Next.js route file: transport wiring only. Logic lives in src/interface/http/controllers.
export { whoAmI as GET, deleteMe as DELETE } from "@/interface/http/controllers/me";
export { preflight as OPTIONS } from "@/interface/http/handlers";
