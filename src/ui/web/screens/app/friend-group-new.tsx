import type { Metadata } from "next";
import { app } from "@/interface/app";
import { requireUser } from "@/interface/web/session";
import { PageHeader } from "@/ui/web/components/app/page-header";
import { GroupForm } from "@/ui/web/components/friends/friend-forms";

export const metadata: Metadata = { title: "Add group" };

export default async function NewGroupPage() {
  const ctx = await requireUser();
  const [people, currency] = await Promise.all([app.friends.listParticipants(ctx), app.friends.defaultCurrency(ctx)]);

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-6 py-4">
      <PageHeader title="Add group" description="A running total for a set of people — a trip, a flat, the dinner crowd." />
      <GroupForm people={people} currency={currency} />
    </div>
  );
}
