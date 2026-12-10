import { describe, expect, it } from "vitest";
import { safeNextPath, withNext } from "./next-path";

describe("safeNextPath", () => {
  it("keeps paths on this site, with their query and hash", () => {
    expect(safeNextPath("/items/abc")).toBe("/items/abc");
    expect(safeNextPath("/people?range=all")).toBe("/people?range=all");
    expect(safeNextPath("/friends/u1#settle")).toBe("/friends/u1#settle");
    expect(safeNextPath("/onboarding?join=1")).toBe("/onboarding?join=1");
  });

  it("refuses anything that could leave the site", () => {
    for (const bad of [
      "https://evil.example/x",
      "//evil.example/x",
      "/\\evil.example",
      "\\\\evil.example",
      "javascript:alert(1)",
      "/\tevil",
      " /items",
      "items",
      "",
      null,
      undefined,
      ["/items"],
    ]) {
      expect(safeNextPath(bad), String(bad)).toBeNull();
    }
  });

  it("refuses the auth pages and the API", () => {
    expect(safeNextPath("/login")).toBeNull();
    expect(safeNextPath("/login?next=/home")).toBeNull();
    expect(safeNextPath("/signup")).toBeNull();
    expect(safeNextPath("/api/v1/me")).toBeNull();
    expect(safeNextPath("/loginx")).toBe("/loginx");
  });

  it("refuses paths that only become another site after normalisation", () => {
    for (const bad of ["/.//evil.example", "/..//evil.example", "/x/..//evil.example", "/%2e//evil.example", "/./%2e//evil.example/login"]) {
      expect(safeNextPath(bad), bad).toBeNull();
    }
  });

  it("normalises dot segments before checking", () => {
    expect(safeNextPath("/items/../login")).toBeNull();
    expect(safeNextPath("/a/../items")).toBe("/items");
  });
});

describe("withNext", () => {
  it("appends an encoded next parameter only when there is one", () => {
    expect(withNext("/signup", "/items/a?b=1")).toBe("/signup?next=%2Fitems%2Fa%3Fb%3D1");
    expect(withNext("/signup?join=1", "/home")).toBe("/signup?join=1&next=%2Fhome");
    expect(withNext("/signup", null)).toBe("/signup");
  });
});
