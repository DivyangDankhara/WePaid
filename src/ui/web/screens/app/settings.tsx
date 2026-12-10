import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRightIcon } from "lucide-react";
import { PageHeader } from "@/ui/web/components/app/page-header";
import { SectionCard } from "@/ui/web/components/app/section-card";
import { LeaveHousehold } from "@/ui/web/components/profile/leave-household";
import { HouseholdForm, InviteCode, MembersList, type SettingsMember } from "@/ui/web/components/settings/settings-forms";
import { Button } from "@/ui/web/components/ui/button";
import { todayISO } from "@wepaid/core/domain/dates";
import { app } from "@/interface/app";
import { requireMember } from "@/interface/web/session";

export const metadata: Metadata = { title: "Household" };

export default async function SettingsPage() {
  const ctx = await requireMember();
  const { household, member } = ctx;
  const isOwner = member.role === "owner";
  const [all, periods, allowedCurrencies] = await Promise.all([
    app.household.listMembersIncludingFormer(ctx),
    app.household.periods(ctx),
    isOwner ? app.household.allowedCurrencies(ctx) : Promise.resolve([household.currency]),
  ]);
  const active = all.filter((m) => !m.leftAt);
  const departed = all.filter((m) => m.leftAt);

  const toRow = (m: (typeof all)[number]): SettingsMember => {
    const own = periods.filter((p) => p.memberId === m.id); // oldest first
    return {
      id: m.id,
      displayName: m.displayName,
      color: m.color,
      role: m.role,
      // Emails are for the owner, who manages membership; members see names only.
      email: isOwner ? m.email : null,
      since: own[0]?.startDate ?? todayISO(m.joinedAt, household.timeZone),
      sinceLimit: own[0]?.endDate ?? own[1]?.startDate ?? null,
      leftOn: m.leftAt ? (own.at(-1)?.endDate ?? todayISO(m.leftAt, household.timeZone)) : null,
      isMe: m.id === member.id,
    };
  };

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

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 md:items-start">
        <SectionCard title="Household" description={isOwner ? "Name, currency and time zone" : "Name, currency and time zone (owner only)"}>
          <HouseholdForm
            name={household.name}
            currency={household.currency}
            timeZone={household.timeZone}
            canEdit={isOwner}
            allowedCurrencies={allowedCurrencies}
          />
        </SectionCard>

        <SectionCard title="Invite code" description="Share this to add someone">
          {/* Keyed on the code: removing a member rotates it, and the new one must replace the old in state. */}
          <InviteCode key={household.inviteCode} code={household.inviteCode} householdName={household.name} canRegenerate={isOwner} />
        </SectionCard>

        <SectionCard
          title="Members"
          description={`${active.length} active${departed.length ? ` · ${departed.length} former` : ""}`}
          className="md:col-span-2"
        >
          <div id="members" />
          <MembersList members={active.map(toRow)} isOwner={isOwner} />
          {departed.length ? (
            <details className="mt-4 text-sm">
              <summary className="cursor-pointer text-muted-foreground select-none hover:text-foreground">Former members</summary>
              <div className="mt-3">
                <MembersList members={departed.map(toRow)} isOwner={false} canEditSince={isOwner} />
              </div>
            </details>
          ) : null}
        </SectionCard>

        <SectionCard title="Leave this household" className="md:col-span-2">
          <LeaveHousehold householdName={household.name} isOwner={isOwner} othersCount={active.length - 1} />
        </SectionCard>
      </div>
    </div>
  );
}
