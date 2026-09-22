import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRightIcon } from "lucide-react";
import { PageHeader } from "@/ui/web/components/app/page-header";
import { SectionCard } from "@/ui/web/components/app/section-card";
import { LeaveHousehold } from "@/ui/web/components/profile/leave-household";
import { HouseholdForm, InviteCode, MembersList } from "@/ui/web/components/settings/settings-forms";
import { Button } from "@/ui/web/components/ui/button";
import { formatDateFull, toISODate } from "@/domain/dates";
import { app } from "@/interface/app";
import { requireMember } from "@/interface/web/session";

export const metadata: Metadata = { title: "Household" };

export default async function SettingsPage() {
  const ctx = await requireMember();
  const { household, member } = ctx;
  const isOwner = member.role === "owner";
  const all = await app.household.listMembersIncludingFormer(ctx);
  const active = all.filter((m) => !m.leftAt);
  const departed = all.filter((m) => m.leftAt);

  const toRow = (m: (typeof all)[number]) => ({
    id: m.id,
    displayName: m.displayName,
    color: m.color,
    role: m.role,
    email: m.email,
    joinedAt: formatDateFull(toISODate(m.joinedAt)),
    isMe: m.id === member.id,
  });

  return (
    <div className="flex flex-col gap-5 py-4">
      <PageHeader
        title={household.name}
        description={isOwner ? "You own this household." : "Managed by the owner — you can view everything here."}
        actions={
          <Button variant="outline" render={<Link href="/profile" />}>
            Your profile <ArrowRightIcon data-icon="inline-end" />
          </Button>
        }
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <SectionCard title="Household" description={isOwner ? "Name and currency" : "Name and currency (owner only)"}>
          <HouseholdForm name={household.name} currency={household.currency} canEdit={isOwner} />
        </SectionCard>

        <SectionCard title="Invite code" description="Share this to add someone">
          <InviteCode code={household.inviteCode} canRegenerate={isOwner} />
        </SectionCard>

        <SectionCard
          title="Members"
          description={`${active.length} active${departed.length ? ` · ${departed.length} left` : ""}`}
          className="lg:col-span-2"
        >
          <div id="members" />
          <MembersList members={active.map(toRow)} isOwner={isOwner} />
          {departed.length ? (
            <details className="mt-4 text-sm">
              <summary className="cursor-pointer text-muted-foreground select-none hover:text-foreground">Former members</summary>
              <div className="mt-3 opacity-70">
                <MembersList members={departed.map(toRow)} isOwner={false} />
              </div>
            </details>
          ) : null}
        </SectionCard>

        <SectionCard title="Leave this household" className="lg:col-span-2">
          <LeaveHousehold
            householdName={household.name}
            inviteCode={household.inviteCode}
            isOwner={isOwner}
            othersCount={active.length - 1}
          />
        </SectionCard>
      </div>
    </div>
  );
}
