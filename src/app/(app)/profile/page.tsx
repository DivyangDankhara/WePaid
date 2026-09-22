import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRightIcon, CrownIcon } from "lucide-react";
import { MemberAvatar } from "@/components/app/member-avatar";
import { Money } from "@/components/app/money";
import { PageHeader } from "@/components/app/page-header";
import { SectionCard } from "@/components/app/section-card";
import { SignOutButton } from "@/components/onboarding/sign-out-button";
import { AccountNameForm, ChangePasswordForm } from "@/components/profile/account-forms";
import { LeaveHousehold } from "@/components/profile/leave-household";
import { ProfileForm } from "@/components/settings/settings-forms";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDateFull, toISODate } from "@/lib/dates";
import { getActiveMembers, getExpenseRows } from "@/lib/queries";
import { requireMember } from "@/lib/session";
import { itemMemberMatrix } from "@/lib/stats";

export const metadata: Metadata = { title: "Your profile" };

export default async function ProfilePage() {
  const { householdId, household, member, session } = await requireMember();
  const isOwner = member.role === "owner";
  const [members, rows] = await Promise.all([getActiveMembers(householdId), getExpenseRows(householdId)]);
  const others = members.filter((m) => m.id !== member.id).length;
  const paidAllTime = itemMemberMatrix(rows).memberTotals.get(member.id) ?? 0;
  const paidCount = rows.filter((r) => r.paidByMemberId === member.id).length;

  return (
    <div className="flex flex-col gap-5 py-4">
      <div className="flex items-center gap-4">
        <MemberAvatar name={member.displayName} color={member.color} size="lg" />
        <PageHeader title={member.displayName} description={session.user.email} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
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
              <dt className="text-xs text-muted-foreground">Joined</dt>
              <dd className="mt-0.5 font-medium">{formatDateFull(toISODate(member.joinedAt))}</dd>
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
                <Money minor={paidAllTime} currency={household.currency} />{" "}
                <span className="text-xs font-normal text-muted-foreground">
                  · {paidCount} expense{paidCount === 1 ? "" : "s"}
                </span>
              </dd>
            </div>
          </dl>
          <p className="mt-4 text-sm text-muted-foreground">
            {isOwner
              ? "You created this household. You can rename it, change its currency, share or rotate the invite code, and manage members."
              : "You joined with an invite code. The owner manages the household settings and members."}
          </p>
          <div className="mt-4 border-t pt-4">
            <LeaveHousehold householdName={household.name} inviteCode={household.inviteCode} isOwner={isOwner} othersCount={others} />
          </div>
        </SectionCard>

        <SectionCard title="Account" description="How you sign in">
          <AccountNameForm name={session.user.name} email={session.user.email} />
        </SectionCard>

        <SectionCard title="Password" description="Changing it signs out your other devices">
          <ChangePasswordForm />
        </SectionCard>

        <SectionCard title="Session" className="lg:col-span-2">
          <div className="text-sm text-muted-foreground">
            Signed in as {session.user.email} on this device. <SignOutButton />
          </div>
        </SectionCard>
      </div>
    </div>
  );
}
