import { describe, expect, it } from "vitest";
import { budgetStatus } from "@wepaid/core/domain/budget";
import { meterText } from "@/ui/web/components/personal/budget-meter";

describe("meterText", () => {
  it("says 'over' in words with the real percentage, never capped at 100%", () => {
    const over = budgetStatus(100000, 150000, "2026-09", "2026-09-15")!;
    expect(meterText(over, "INR")).toBe("₹1,500 of ₹1,000 (150%), over budget by ₹500");
  });

  it("names the pace and what is left when under budget", () => {
    const under = budgetStatus(100000, 10000, "2026-09", "2026-09-15")!;
    expect(meterText(under, "INR")).toMatch(/^₹100 of ₹1,000 \(10%\), on track, ₹900 left$/);
  });
});
