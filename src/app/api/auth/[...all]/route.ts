// Next.js route file: transport wiring only. Logic lives in src/interface/http/controllers.
import { toNextJsHandler } from "better-auth/next-js";
import { auth } from "@/infrastructure/auth/better-auth";

export const { GET, POST } = toNextJsHandler(auth);
