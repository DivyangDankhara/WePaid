import { describe, expect, it } from "vitest";
import { nextFilterQuery } from "@/ui/web/components/app/url-filters";

describe("nextFilterQuery", () => {
  it("starts again at page 1 when a filter changes", () => {
    expect(nextFilterQuery("?page=2", { item: "car" })).toBe("item=car");
    expect(nextFilterQuery("page=3&q=fuel", { q: "fuel service" })).toBe("q=fuel+service");
  });

  it("changes nothing (and keeps the page) when the values are the same", () => {
    expect(nextFilterQuery("page=2&q=fuel", { q: "fuel" })).toBeNull();
    expect(nextFilterQuery("page=2", { q: "" })).toBeNull();
  });

  it("builds on the latest query, so a filter picked while search is pending survives", () => {
    // Pick an item while "Groc" is still debouncing: the pick sends both.
    const afterPick = nextFilterQuery("", { item: "car", q: "Groc" })!;
    expect(new URLSearchParams(afterPick).get("item")).toBe("car");
    // The debounce then fires against that query and has nothing left to do.
    expect(nextFilterQuery(afterPick, { q: "Groc" })).toBeNull();
    // Two quick picks compose.
    const both = nextFilterQuery(afterPick, { member: "m1", q: "Groc" })!;
    expect(Object.fromEntries(new URLSearchParams(both))).toEqual({ item: "car", q: "Groc", member: "m1" });
  });

  it("removes a filter set to empty", () => {
    expect(nextFilterQuery("item=car&month=2026-09", { item: "" })).toBe("month=2026-09");
  });
});
