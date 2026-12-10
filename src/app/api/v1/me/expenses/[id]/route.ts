// Next.js route file: transport wiring only. Logic lives in src/interface/http/controllers.
export { getExpense as GET, updateExpense as PATCH, deleteExpense as DELETE } from "@/interface/http/controllers/personal";
export { preflight as OPTIONS, methodNotAllowed as POST, methodNotAllowed as PUT } from "@/interface/http/handlers";
