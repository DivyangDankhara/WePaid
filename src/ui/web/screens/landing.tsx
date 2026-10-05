import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Landing } from "@/ui/web/components/landing/landing";
import { getMembership } from "@/interface/web/session";

export const metadata: Metadata = {
  title: "WePaid — who paid for the car this year?",
  description:
    "WePaid is the household ledger where things come first: every expense is tagged to a shared thing, the person who paid and who it was for. What the car cost, who paid for it, what each person has put in — plus a private personal ledger, and a friends ledger that splits and settles up.",
  openGraph: {
    title: "WePaid",
    description: "Who paid for the car this year? Household spending, tracked by the things you share — the car, the kitchen, the geyser.",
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
