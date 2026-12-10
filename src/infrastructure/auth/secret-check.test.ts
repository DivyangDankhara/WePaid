import { describe, expect, it } from "vitest";
import { authSecretProblem } from "./secret-check";

describe("authSecretProblem", () => {
  it("refuses a missing or placeholder secret, and warns about a short one", () => {
    expect(authSecretProblem(undefined)).toMatchObject({ message: expect.stringMatching(/not set/), fatal: true });
    expect(authSecretProblem("change-me-to-a-long-random-string")).toMatchObject({ message: expect.stringMatching(/placeholder/), fatal: true });
    // Short is a warning: an existing deployment keeps running.
    expect(authSecretProblem("short")).toMatchObject({ message: expect.stringMatching(/shorter than 32/), fatal: false });
  });
  it("accepts a real one", () => {
    expect(authSecretProblem("ci-only-secret-not-used-anywhere-else-0123456789")).toBeNull();
  });
});
