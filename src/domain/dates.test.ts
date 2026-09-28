import { describe, expect, it } from "vitest";
import {
  addDaysISO,
  isValidISODate,
  isValidMonthKey,
  lastNMonthKeys,
  latestEntryDateISO,
  monthRange,
  monthsBetween,
  relativeDay,
  shiftMonthKey,
  toISODate,
} from "./dates";

describe("dates", () => {
  it("toISODate uses local calendar date", () => {
    expect(toISODate(new Date(2026, 8, 21, 23, 59))).toBe("2026-09-21");
    expect(toISODate(new Date(2026, 0, 1, 0, 0))).toBe("2026-01-01");
  });
  it("monthRange covers the whole month incl. leap years", () => {
    expect(monthRange("2026-09")).toEqual({ from: "2026-09-01", to: "2026-09-30" });
    expect(monthRange("2024-02")).toEqual({ from: "2024-02-01", to: "2024-02-29" });
    expect(monthRange("2026-02")).toEqual({ from: "2026-02-01", to: "2026-02-28" });
  });
  it("lastNMonthKeys crosses year boundaries oldest-first", () => {
    expect(lastNMonthKeys(3, "2026-01")).toEqual(["2025-11", "2025-12", "2026-01"]);
    expect(lastNMonthKeys(12, "2026-09")[0]).toBe("2025-10");
    expect(lastNMonthKeys(1, "2026-09")).toEqual(["2026-09"]);
  });
  it("shiftMonthKey", () => {
    expect(shiftMonthKey("2026-01", -1)).toBe("2025-12");
    expect(shiftMonthKey("2026-12", 1)).toBe("2027-01");
  });
  it("monthsBetween is inclusive and never below 1", () => {
    expect(monthsBetween("2026-09-01", "2026-09-21")).toBe(1);
    expect(monthsBetween("2026-01-15", "2026-09-21")).toBe(9);
    expect(monthsBetween("2025-10-01", "2026-09-21")).toBe(12);
    expect(monthsBetween("2027-01-01", "2026-09-21")).toBe(1);
  });
  it("validates ISO dates strictly", () => {
    expect(isValidISODate("2026-09-21")).toBe(true);
    expect(isValidISODate("2026-02-30")).toBe(false);
    expect(isValidISODate("2026-13-01")).toBe(false);
    expect(isValidISODate("21-09-2026")).toBe(false);
  });
  it("addDaysISO crosses month, year and leap-day boundaries", () => {
    expect(addDaysISO("2026-09-23", 1)).toBe("2026-09-24");
    expect(addDaysISO("2026-09-30", 1)).toBe("2026-10-01");
    expect(addDaysISO("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDaysISO("2024-02-28", 1)).toBe("2024-02-29");
    expect(addDaysISO("2026-02-28", 1)).toBe("2026-03-01");
    expect(addDaysISO("2026-01-01", -1)).toBe("2025-12-31");
    expect(addDaysISO("2026-03-29", 1)).toBe("2026-03-30"); // EU DST switch
  });
  it("latestEntryDateISO is tomorrow on the local calendar", () => {
    expect(latestEntryDateISO(new Date(2026, 8, 23, 0, 5))).toBe("2026-09-24");
    expect(latestEntryDateISO(new Date(2026, 11, 31, 23, 59))).toBe("2027-01-01");
  });
  it("validates month keys", () => {
    expect(isValidMonthKey("2026-09")).toBe(true);
    expect(isValidMonthKey("2026-12")).toBe(true);
    for (const bad of ["2026-13", "2026-00", "2026-9", "abc", "2026-09-01", ""]) expect(isValidMonthKey(bad)).toBe(false);
  });
  it("relativeDay", () => {
    const now = new Date(2026, 8, 21);
    expect(relativeDay("2026-09-21", now)).toBe("Today");
    expect(relativeDay("2026-09-20", now)).toBe("Yesterday");
    expect(relativeDay("2026-09-01", now)).toMatch(/^1 Sept?$/);
    expect(relativeDay("2025-12-25", now)).toBe("25 Dec 2025");
  });
});
