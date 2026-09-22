// Next.js route file: transport wiring only. Logic lives in src/interface/http/controllers.
export { listMembers as GET } from "@/interface/http/controllers/household";
export { preflight as OPTIONS } from "@/interface/http/handlers";
