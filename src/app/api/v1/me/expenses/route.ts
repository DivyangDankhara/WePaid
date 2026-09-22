// Next.js route file: transport wiring only. Logic lives in src/interface/http/controllers.
export { listExpenses as GET, createExpense as POST } from "@/interface/http/controllers/personal";
export { preflight as OPTIONS } from "@/interface/http/handlers";
