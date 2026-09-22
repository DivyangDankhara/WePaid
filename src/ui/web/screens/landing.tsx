import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Landing } from "@/ui/web/components/landing/landing";
import { getMembership } from "@/interface/web/session";

export const metadata: Metadata = {
  title: "Sharehold — household spending, by the things you share",
  description:
    "Know what the car really costs, and who has been paying for it. Sharehold tags every household expense to a shared thing and a person: per-item costs, per-person totals, no settling up.",
  openGraph: {
    title: "Sharehold",
    description: "Household spending, tracked by the things you share — the car, the kitchen, the geyser.",
    type: "website",
  },
};

/** Marketing page for visitors; signed-in members go straight to their dashboard. */
export default async function RootPage() {
  const m = await getMembership();
  if (m?.member) redirect("/home");
  if (m) redirect("/onboarding");
  return <Landing />;
}
