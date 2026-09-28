// Next.js route file: transport wiring only. Logic lives in src/interface/http/controllers.
export { listSettlements as GET, settle as POST } from "@/interface/http/controllers/friends";
export { preflight as OPTIONS } from "@/interface/http/handlers";
