// Next.js route file: transport wiring only. Logic lives in src/interface/http/controllers.
export { getItem as GET, updateItem as PATCH, deleteItem as DELETE } from "@/interface/http/controllers/items";
export { preflight as OPTIONS, methodNotAllowed as POST, methodNotAllowed as PUT } from "@/interface/http/handlers";
