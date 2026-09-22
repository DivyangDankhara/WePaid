// Next.js route file: transport wiring only. Logic lives in src/interface/http/controllers.
export { listItems as GET, createItem as POST } from "@/interface/http/controllers/items";
export { preflight as OPTIONS } from "@/interface/http/handlers";
