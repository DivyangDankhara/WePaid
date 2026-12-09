/**
 * The web authorization boundary: who is let through, and where everyone else is sent. Only the
 * Next.js plumbing and the session/membership lookups are faked; the redirect rules are real.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

class RedirectSignal extends Error {
  constructor(public url: string) {
    super(`redirect:${url}`);
  }
}

const state = vi.hoisted(() => ({
  headers: new Headers(),
  user: null as null | { userId: string; user: { id: string; name: string; email: string } },
  member: null as null | { userId: string; member: { id: string }; household: { id: string } },
}));

vi.mock("server-only", () => ({}));
vi.mock("react", async (original) => ({ ...(await original<typeof import("react")>()), cache: <T>(fn: T) => fn }));
vi.mock("next/headers", () => ({ headers: async () => state.headers }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new RedirectSignal(url);
  },
}));
vi.mock("@/interface/context", () => ({
  resolveUser: async () => state.user,
  memberOf: async () => state.member,
}));
vi.mock("@/interface/app", () => ({
  app: { personal: { withProfile: async (user: { userId: string }) => ({ ...user, profile: { userId: user.userId, currency: "INR" } }) } },
}));

import { REQUEST_PATH_HEADER } from "@/interface/web/request-path";
import { getMembership, requireMember, requireMemberWithPersonal, requirePersonal, requireUser } from "@/interface/web/session";

const alex = { userId: "u-alex", user: { id: "u-alex", name: "Alex", email: "alex@x" } };
const membership = { userId: "u-alex", member: { id: "m-alex" }, household: { id: "h-1" } };

const redirectOf = async (call: () => Promise<unknown>) => {
  const err = await call().catch((e: unknown) => e);
  expect(err).toBeInstanceOf(RedirectSignal);
  return (err as RedirectSignal).url;
};

beforeEach(() => {
  state.headers = new Headers();
  state.user = null;
  state.member = null;
});

describe("signed out", () => {
  it("sends you to sign in, and back to the page you were opening", async () => {
    state.headers.set(REQUEST_PATH_HEADER, "/items/abc?x=1");
    expect(await redirectOf(requireMember)).toBe("/login?next=%2Fitems%2Fabc%3Fx%3D1");
    expect(await redirectOf(requireUser)).toBe("/login?next=%2Fitems%2Fabc%3Fx%3D1");
    expect(await redirectOf(requirePersonal)).toBe("/login?next=%2Fitems%2Fabc%3Fx%3D1");
  });

  it("names no next page for Home, the root, an unknown page or anything off-site", async () => {
    for (const path of ["/home", "/", "//evil.example/x", "https://evil.example/"]) {
      state.headers.set(REQUEST_PATH_HEADER, path);
      expect(await redirectOf(requireMember), path).toBe("/login");
    }
    state.headers.delete(REQUEST_PATH_HEADER);
    expect(await redirectOf(requireMember)).toBe("/login");
  });

  it("a server action returns to the page it was posted from, but only on this site", async () => {
    state.headers.set("next-action", "abc");
    state.headers.set("host", "wepaid.example");
    state.headers.set("referer", "https://wepaid.example/expenses?month=2026-09");
    expect(await redirectOf(requireMember)).toBe("/login?next=%2Fexpenses%3Fmonth%3D2026-09");
    state.headers.set("referer", "https://evil.example/expenses");
    expect(await redirectOf(requireMember)).toBe("/login");
    state.headers.set("referer", "not a url");
    expect(await redirectOf(requireMember)).toBe("/login");
  });

  it("getMembership is null, not a redirect", async () => {
    expect(await getMembership()).toBeNull();
  });
});

describe("signed in", () => {
  beforeEach(() => {
    state.user = alex;
  });

  it("without a household: household pages go to onboarding; account and personal pages work", async () => {
    expect(await redirectOf(requireMember)).toBe("/onboarding");
    expect(await redirectOf(requireMemberWithPersonal)).toBe("/onboarding");
    expect(await requireUser()).toEqual(alex);
    expect(await requirePersonal()).toMatchObject({ userId: "u-alex", household: null, member: null, profile: { userId: "u-alex" } });
    expect(await getMembership()).toEqual({ user: alex, member: null, household: null });
  });

  it("with a household: everything is let through, with the membership attached", async () => {
    state.member = membership;
    expect(await requireMember()).toEqual(membership);
    expect(await requireMemberWithPersonal()).toMatchObject({ ...membership, profile: { userId: "u-alex" } });
    expect(await requirePersonal()).toMatchObject({ household: { id: "h-1" }, member: { id: "m-alex" } });
    expect(await getMembership()).toEqual({ user: alex, member: membership.member, household: membership.household });
  });
});
