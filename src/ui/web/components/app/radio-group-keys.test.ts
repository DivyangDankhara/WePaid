import { describe, expect, it } from "vitest";
import { nextRadioIndex, radioTabIndex } from "@/ui/web/components/app/radio-group-keys";

describe("nextRadioIndex", () => {
  it("moves with the arrows and wraps around", () => {
    expect(nextRadioIndex("ArrowRight", 0, 3)).toBe(1);
    expect(nextRadioIndex("ArrowDown", 2, 3)).toBe(0);
    expect(nextRadioIndex("ArrowLeft", 0, 3)).toBe(2);
    expect(nextRadioIndex("ArrowUp", 1, 3)).toBe(0);
  });

  it("jumps with Home and End", () => {
    expect(nextRadioIndex("Home", 2, 3)).toBe(0);
    expect(nextRadioIndex("End", 0, 3)).toBe(2);
  });

  it("starts from an end when nothing is selected", () => {
    expect(nextRadioIndex("ArrowRight", -1, 3)).toBe(0);
    expect(nextRadioIndex("ArrowLeft", -1, 3)).toBe(2);
  });

  it("ignores other keys and empty groups", () => {
    expect(nextRadioIndex("Enter", 0, 3)).toBeNull();
    expect(nextRadioIndex("a", 0, 3)).toBeNull();
    expect(nextRadioIndex("ArrowRight", -1, 0)).toBeNull();
  });
});

describe("radioTabIndex", () => {
  it("makes the selected option the only Tab stop, or the first when none is selected", () => {
    expect([0, 1, 2].map((i) => radioTabIndex(i === 1, i, true))).toEqual([-1, 0, -1]);
    expect([0, 1, 2].map((i) => radioTabIndex(false, i, false))).toEqual([0, -1, -1]);
  });
});
