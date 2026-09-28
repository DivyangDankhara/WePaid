// Next.js route file: transport wiring only. Logic lives in src/interface/http/controllers.
export { respondToRequest as POST, removeFriend as DELETE } from "@/interface/http/controllers/friends";
export { preflight as OPTIONS } from "@/interface/http/handlers";
