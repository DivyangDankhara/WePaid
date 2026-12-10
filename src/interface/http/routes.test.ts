/**
 * Every /api/v1 route answers every verb with JSON: the ones it supports, and a 405
 * `method_not_allowed` for the rest (Next.js would otherwise send an empty, header-less 405).
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const ROOT = join(process.cwd(), "src/app/api/v1");
const routeFiles = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? routeFiles(path) : name === "route.ts" ? [path] : [];
  });

describe("/api/v1 route files", () => {
  const files = routeFiles(ROOT);
  it("found the route files", () => {
    expect(files.length).toBeGreaterThan(30);
  });
  it.each(files.map((f) => [f.slice(ROOT.length) || "/"]))("%s exports every verb", (rel) => {
    const source = readFileSync(join(ROOT, rel), "utf8");
    for (const verb of ["GET", "POST", "PATCH", "PUT", "DELETE"]) expect(source, verb).toMatch(new RegExp(`\\bas ${verb}\\b`));
  });
});

describe("methodNotAllowed", () => {
  it("answers with the JSON error shape", async () => {
    const { methodNotAllowed } = await import("@/interface/http/handlers");
    const res = await methodNotAllowed(new Request("http://localhost/api/v1/items", { method: "PUT" }));
    expect(res.status).toBe(405);
    expect(await res.json()).toMatchObject({ error: { code: "method_not_allowed" } });
  });
});

describe("readJson", () => {
  it("refuses a body over 64 KB with 413, before or after reading it", async () => {
    const { readJson } = await import("@/interface/http/handlers");
    const big = JSON.stringify({ note: "x".repeat(70 * 1024) });
    const declared = new Request("http://localhost/api/v1/items", { method: "POST", headers: { "content-type": "application/json", "content-length": String(big.length) }, body: big });
    await expect(readJson(declared)).rejects.toMatchObject({ status: 413, code: "payload_too_large" });
    const undeclared = new Request("http://localhost/api/v1/items", { method: "POST", headers: { "content-type": "application/json" }, body: big });
    await expect(readJson(undeclared)).rejects.toMatchObject({ status: 413 });
    const ok = new Request("http://localhost/api/v1/items", { method: "POST", headers: { "content-type": "application/json" }, body: '{"a":1}' });
    expect(await readJson(ok)).toEqual({ a: 1 });
  });
});
