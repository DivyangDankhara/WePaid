import { describe, expect, it } from "vitest";
import {
  addDaysISO,
  canonicalTimeZone,
  currentMonthKey,
  dateInZone,
  isValidISODate,
  isValidMonthKey,
  isValidTimeZone,
  startOfYearISO,
  todayISO,
  lastNMonthKeys,
  latestEntryDateISO,
  monthRange,
  monthsBetween,
  relativeDay,
  shiftMonthKey,
  toISODate,
} from "./dates";

describe("time zones", () => {
  // 30 Sep 2026, 19:00 UTC = 1 Oct 2026, 00:30 in India.
  const justAfterMidnightInIndia = new Date(Date.UTC(2026, 8, 30, 19, 0));

  it("reads the calendar date in the household's zone, not the server's", () => {
    expect(dateInZone(justAfterMidnightInIndia, "Asia/Kolkata")).toBe("2026-10-01");
    expect(dateInZone(justAfterMidnightInIndia, "UTC")).toBe("2026-09-30");
  });

  it("puts 'this month' and 'this year' in the household's zone", () => {
    expect(todayISO(justAfterMidnightInIndia, "Asia/Kolkata")).toBe("2026-10-01");
    expect(currentMonthKey(justAfterMidnightInIndia, "Asia/Kolkata")).toBe("2026-10");
    const newYearInIndia = new Date(Date.UTC(2026, 11, 31, 19, 0));
    expect(startOfYearISO(newYearInIndia, "Asia/Kolkata")).toBe("2027-01-01");
    expect(startOfYearISO(newYearInIndia, "UTC")).toBe("2026-01-01");
  });

  it("labels Today and Yesterday in the household's zone", () => {
    expect(relativeDay("2026-10-01", justAfterMidnightInIndia, "Asia/Kolkata")).toBe("Today");
    expect(relativeDay("2026-09-30", justAfterMidnightInIndia, "Asia/Kolkata")).toBe("Yesterday");
  });

  it("recognises real zones only", () => {
    expect(isValidTimeZone("Asia/Kolkata")).toBe(true);
    expect(isValidTimeZone("Europe/London")).toBe(true);
    expect(isValidTimeZone("Mars/Olympus")).toBe(false);
  });

  it("uses the current name for zones devices still report under an old one", () => {
    // Chrome and Edge on Windows report India as Asia/Calcutta.
    expect(isValidTimeZone("Asia/Calcutta")).toBe(true);
    expect(canonicalTimeZone("Asia/Calcutta")).toBe("Asia/Kolkata");
    expect(canonicalTimeZone("Asia/Kolkata")).toBe("Asia/Kolkata");
    expect(canonicalTimeZone("Europe/London")).toBe("Europe/London");
  });
});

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
  it("latestEntryDateISO is tomorrow in the ledger's zone, or UTC's today + 2 without one", () => {
    const at = new Date(Date.UTC(2026, 8, 22, 20, 0)); // 22 Sep 20:00 UTC = 23 Sep 01:30 in India
    expect(latestEntryDateISO(at, "Asia/Kolkata")).toBe("2026-09-24");
    expect(latestEntryDateISO(at, "America/New_York")).toBe("2026-09-23");
    expect(latestEntryDateISO(at)).toBe("2026-09-24");
    expect(latestEntryDateISO(new Date(Date.UTC(2026, 11, 31, 12)), "Asia/Kolkata")).toBe("2027-01-01");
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

describe("time zone names", () => {
  it("stores the proper name whatever the letter case, through the alias map", async () => {
    const { canonicalTimeZone } = await import("./dates");
    expect(canonicalTimeZone("asia/calcutta")).toBe("Asia/Kolkata");
    expect(canonicalTimeZone("europe/london")).toBe("Europe/London");
  });
  it("refuses offsets and abbreviations", async () => {
    const { isValidTimeZone } = await import("./dates");
    for (const z of ["+05:30", "EST", "IST", "GMT+5"]) expect(isValidTimeZone(z), z).toBe(false);
    for (const z of ["UTC", "Asia/Kolkata", "America/Argentina/Buenos_Aires", "Etc/GMT+5"]) expect(isValidTimeZone(z), z).toBe(true);
  });
});
