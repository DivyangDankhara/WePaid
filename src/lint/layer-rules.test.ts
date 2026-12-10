/**
 * The layer rules guard the architecture, so they are tested too: each import below must be
 * refused in the file it is linted as, and the allowed ones must pass.
 */
import { ESLint } from "eslint";
import { describe, expect, it } from "vitest";

const eslint = new ESLint({ cwd: process.cwd() });

async function problems(code: string, filePath: string) {
  const [result] = await eslint.lintText(code, { filePath });
  return result.messages.filter((m) => ["no-restricted-imports", "no-restricted-syntax", "no-restricted-globals"].includes(m.ruleId ?? ""));
}

describe("layer rules", () => {
  const refused: [string, string][] = [
    ['import { db } from "../../infrastructure/db/client";\nexport const x = db;', "src/ui/web/components/x.tsx"],
    ['import { db } from "./../../infrastructure/db/client";\nexport const x = db;', "src/ui/web/components/x.tsx"],
    ['import { db } from "src/infrastructure/db/client";\nexport const x = db;', "src/ui/web/components/x.tsx"],
    ['import { createClient } from "@libsql/client";\nexport const x = createClient;', "src/ui/web/components/x.tsx"],
    ['import { auth } from "better-auth";\nexport const x = auth;', "src/ui/web/components/x.tsx"],
    ['export const load = () => import("@/infrastructure/db/client");', "src/ui/web/components/x.tsx"],
    ['import { x } from "../../../../src/infrastructure/db/client";\nexport const y = x;', "packages/core/src/domain/x.ts"],
    ['import { x } from "../ports/expenses";\nexport const y = x;', "packages/core/src/application/use-cases/x.ts"],
    ['export const u = new URL("https://w.example");', "packages/core/src/api/x.ts"],
    ['export const q = new URLSearchParams();', "packages/core/src/api/x.ts"],
  ];
  it.each(refused)("refuses %s in %s", async (code, file) => {
    expect((await problems(code, file)).length).toBeGreaterThan(0);
  });

  const allowed: [string, string][] = [
    ['import { app } from "@/interface/app";\nexport const x = app;', "src/ui/web/components/x.tsx"],
    ['import { authClient } from "better-auth/react";\nexport const x = authClient;', "src/ui/web/components/x.tsx"],
    ['import { formatMoney } from "@wepaid/core/domain/money";\nexport const x = formatMoney;', "packages/core/src/api/x.ts"],
    ['export const load = () => import("@/ui/web/components/app/monthly-bars");', "src/ui/web/components/x.tsx"],
  ];
  it.each(allowed)("allows %s in %s", async (code, file) => {
    expect(await problems(code, file)).toEqual([]);
  });
}, 60_000);
