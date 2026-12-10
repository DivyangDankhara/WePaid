import { describe, expect, it } from "vitest";
import { cleanText, foldKey, isEmoji } from "./text";

describe("cleanText", () => {
  it("normalises to NFC, so the same word typed two ways is equal", () => {
    expect(cleanText("Café")).toBe("Café");
  });
  it("drops zero-width and bidi characters and NULs, but keeps emoji joiners", () => {
    expect(cleanText("Sam​")).toBe("Sam");
    expect(cleanText("‮evil")).toBe("evil");
    expect(cleanText("Fuel\u0000hidden")).toBe("Fuelhidden");
    expect(cleanText("👨‍👩‍👧")).toBe("👨‍👩‍👧");
  });
  it("keeps line breaks only in multi-line text", () => {
    expect(cleanText("a\r\nb")).toBe("a b");
    expect(cleanText("a\r\nb\tc", { multiline: true })).toBe("a\nb c");
  });
});

describe("foldKey", () => {
  it("folds case beyond ASCII", () => {
    expect(foldKey("ÉPICERIE")).toBe(foldKey("épicerie"));
    expect(foldKey(" Groceries ")).toBe("groceries");
  });
});

describe("isEmoji", () => {
  it("accepts emoji, flags and keycaps, and refuses letters", () => {
    for (const e of ["🚗", "👨‍👩‍👧", "🇮🇳", "1️⃣", "❤️"]) expect(isEmoji(e), e).toBe(true);
    for (const e of ["A", "ab", "1", ""]) expect(isEmoji(e), e).toBe(false);
  });
});
