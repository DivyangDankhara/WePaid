import type { Metadata } from "next";
import { Landing } from "@/ui/web/components/landing/landing";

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

/**
 * Marketing page for visitors. Static: it reads no cookie, so it is built once and cached. Someone
 * signed in never gets here, because src/proxy.ts sends a visit with a session cookie to /home.
 */
export default function RootPage() {
  return <Landing />;
}
