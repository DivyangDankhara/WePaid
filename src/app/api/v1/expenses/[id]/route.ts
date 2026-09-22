// Next.js route file: transport wiring only. Logic lives in src/interface/http/controllers.
export { getExpense as GET, updateExpense as PATCH, deleteExpense as DELETE } from "@/interface/http/controllers/expenses";
export { preflight as OPTIONS } from "@/interface/http/handlers";
