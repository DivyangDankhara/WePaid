// Next.js route file: transport wiring only. Logic lives in src/interface/http/controllers.
export { getProfile as GET, updateProfile as PATCH } from "@/interface/http/controllers/personal";
export { preflight as OPTIONS } from "@/interface/http/handlers";
