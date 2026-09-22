// Next.js route file: transport wiring only. Logic lives in src/interface/http/controllers.
export { itemSummary as GET } from "@/interface/http/controllers/items";
export { preflight as OPTIONS } from "@/interface/http/handlers";
