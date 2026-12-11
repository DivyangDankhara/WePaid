import { describe, expect, it } from "vitest";
import { inkOn } from "./colors";
import { MEMBER_COLORS } from "./constants";

describe("inkOn", () => {
  it("picks an ink that reaches 4.5:1 on every member colour", () => {
    expect(MEMBER_COLORS.map(inkOn)).toEqual(["#000000", "#ffffff", "#111111", "#111111", "#111111", "#ffffff", "#ffffff", "#111111"]);
  });
  it("falls back to white for something that is not a colour", () => {
    expect(inkOn("not a colour")).toBe("#ffffff");
  });
});
