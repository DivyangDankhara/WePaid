import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRightIcon, CrownIcon } from "lucide-react";
import { MemberAvatar } from "@/ui/web/components/app/member-avatar";
import { Money } from "@/ui/web/components/app/money";
import { PageHeader } from "@/ui/web/components/app/page-header";
import { SectionCard } from "@/ui/web/components/app/section-card";
import { SignOutButton } from "@/ui/web/components/onboarding/sign-out-button";
import { AccountNameForm, ChangePasswordForm } from "@/ui/web/components/profile/account-forms";
import { DeleteAccount } from "@/ui/web/components/profile/delete-account";
import { SessionsCard } from "@/ui/web/components/profile/sessions-card";
import { LeaveHousehold } from "@/ui/web/components/profile/leave-household";
import { ProfileForm } from "@/ui/web/components/settings/settings-forms";
import { Badge } from "@/ui/web/components/ui/badge";
import { Button } from "@/ui/web/components/ui/button";
import { formatDateFull, todayISO } from "@wepaid/core/domain/dates";
import { app } from "@/interface/app";
import { currentMember, requireUser } from "@/interface/web/session";
import { MEMBER_COLORS } from "@wepaid/core/domain/constants";

export const metadata: Metadata = { title: "Your profile" };

/** Your account (name, password, session) always; your membership too when you are in a household. */
export default async function ProfilePage() {
  const { user } = await requireUser();
  const ctx = await currentMember();
  const ownerWithMembers = ctx?.member.role === "owner" && (await app.household.listMembers(ctx)).length > 1;
  return (
    <div className="flex flex-col gap-5 py-4">
      <div className="flex items-center gap-4">
        <MemberAvatar name={ctx?.member.displayName ?? user.name} color={ctx?.member.color ?? MEMBER_COLORS[0]} size="lg" />
        <PageHeader title={ctx?.member.displayName ?? user.name} description={user.email} />
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 md:items-start">
        {ctx ? (
          <Membership ctx={ctx} />
        ) : (
          <SectionCard title="Household" description="You are not in a household right now" className="md:col-span-2">
            <p className="text-sm text-muted-foreground">
              Your own money and what you share with friends are still here. Start a household, or join one with an invite code.
            </p>
            <div className="mt-4">
              <Button variant="outline" render={<Link href="/onboarding" />}>
                Start or join a household <ArrowRightIcon data-icon="inline-end" />
              </Button>
            </div>
          </SectionCard>
        )}

        <SectionCard title="Account" description="How you sign in">
          <AccountNameForm name={user.name} email={user.email} />
        </SectionCard>

        <SectionCard title="Password" description="Changing it signs out your other devices">
          <ChangePasswordForm />
        </SectionCard>

        <SectionCard title="Where you're signed in" description="A session lasts a year from its last use" className="md:col-span-2">
          <SessionsCard />
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm text-muted-foreground">
            <span>Signed in as {user.email} on this device.</span>
            <SignOutButton />
          </div>
        </SectionCard>

        <SectionCard title="Delete account" className="md:col-span-2">
          <DeleteAccount email={user.email} ownerWithMembers={ownerWithMembers} />
        </SectionCard>
      </div>
    </div>
  );
}

async function Membership({ ctx }: { ctx: NonNullable<Awaited<ReturnType<typeof currentMember>>> }) {
  const { household, member } = ctx;
  const isOwner = member.role === "owner";
  const [members, mine, periods] = await Promise.all([
    app.household.listMembers(ctx),
    app.expenses.aggregate(ctx, { memberId: member.id }),
    app.household.periods(ctx),
  ]);
  // "Member since" is the start of your first stay (the owner can correct it); fall back to the join date.
  const since = periods.find((p) => p.memberId === member.id)?.startDate ?? todayISO(member.joinedAt, household.timeZone);
  const others = members.filter((m) => m.id !== member.id).length;
  const paidAllTime = mine.total;
  const paidCount = mine.count;

  return (
    <>
        <SectionCard title="In this household" description="Name and colour the household sees">
          <ProfileForm displayName={member.displayName} color={member.color} />
        </SectionCard>

        <SectionCard
          title={household.name}
          description="Your membership"
          action={
            <Button variant="ghost" size="sm" render={<Link href="/settings" />}>
              {isOwner ? "Manage" : "View"} <ArrowRightIcon data-icon="inline-end" />
            </Button>
          }
        >
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
            <div>
              <dt className="text-xs text-muted-foreground">Role</dt>
              <dd className="mt-0.5 font-medium">
                {isOwner ? (
                  <Badge variant="secondary" className="gap-1">
                    <CrownIcon /> Owner
                  </Badge>
                ) : (
                  <Badge variant="outline">Member</Badge>
                )}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Member since</dt>
              <dd className="mt-0.5 font-medium">{formatDateFull(since)}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Members</dt>
              <dd className="mt-0.5 font-medium">
                {members.length} active
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">You have paid</dt>
              <dd className="mt-0.5 font-medium">
                <Money minor={paidAllTime} currency={household.currency} round />{" "}
                <span className="text-xs font-normal text-muted-foreground">
                  · {paidCount} expense{paidCount === 1 ? "" : "s"}
                </span>
              </dd>
            </div>
          </dl>
          <p className="mt-4 text-sm text-muted-foreground">
            {isOwner
              ? "You own this household. You can rename it, change its currency, share or rotate the invite code, and manage members."
              : "You joined with an invite code. The owner manages the household settings and members."}
          </p>
          <div className="mt-4 border-t pt-4">
            <LeaveHousehold householdName={household.name} isOwner={isOwner} othersCount={others} />
          </div>
        </SectionCard>
    </>
  );
}
