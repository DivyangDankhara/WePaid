import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRightIcon, ReceiptTextIcon, SettingsIcon, SlidersHorizontalIcon, UserRoundIcon, WalletIcon } from "lucide-react";
import { ThemeChoice, SignOutRow } from "@/ui/web/components/app/account-controls";
import { MemberAvatar } from "@/ui/web/components/app/member-avatar";
import { formatMoney } from "@wepaid/core/domain/money";
import { app } from "@/interface/app";
import { requirePersonal } from "@/interface/web/session";

export const metadata: Metadata = { title: "Me" };

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="px-1 text-xs font-medium tracking-wide text-muted-foreground uppercase">{title}</h2>
      {children}
    </section>
  );
}

function Row({ href, icon: Icon, label, detail }: { href: string; icon: typeof WalletIcon; label: string; detail?: string }) {
  return (
    <li>
      <Link href={href} className="flex min-h-12 items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/50 touch:min-h-14">
        <Icon className="size-5 shrink-0 text-muted-foreground" />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-medium">{label}</span>
          {detail ? <span className="block truncate text-xs text-muted-foreground">{detail}</span> : null}
        </span>
        <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" />
      </Link>
    </li>
  );
}

/**
 * The Me tab on phones: everything in the desktop sidebar's account menu (your profile, Household
 * settings, theme, sign-out) plus your own money, on one page.
 */
export default async function AccountPage() {
  const ctx = await requirePersonal();
  const { member, user, household, profile } = ctx;
  const { monthTotal, overall } = await app.summaries.personal(ctx);
  const spent = formatMoney(monthTotal, profile.currency);
  const spending = overall.budget ? `${spent} of ${formatMoney(overall.budget, profile.currency)} this month` : `${spent} this month`;

  return (
    <div className="flex max-w-xl flex-col gap-6 py-4">
      <h1 className="sr-only">Me</h1>
      <Link href="/profile" className="flex items-center gap-4 rounded-xl border p-4 transition-colors hover:bg-muted/50">
        <MemberAvatar name={member.displayName} color={member.color} size="lg" />
        <span className="min-w-0 flex-1">
          <span className="sr-only">Your profile: </span>
          <span className="block truncate text-lg font-semibold">{member.displayName}</span>
          <span className="block truncate text-sm text-muted-foreground">{user.email}</span>
        </span>
        <ChevronRightIcon className="size-5 shrink-0 text-muted-foreground" />
      </Link>

      <Group title="Your money">
        <ul className="divide-y overflow-hidden rounded-xl border">
          <Row href="/me" icon={WalletIcon} label="Your spending" detail={spending} />
          <Row href="/me/expenses" icon={ReceiptTextIcon} label="My expenses" detail="Only you can see these" />
          <Row href="/me/categories" icon={SlidersHorizontalIcon} label="Categories & budgets" />
        </ul>
      </Group>

      <Group title="Account">
        <ul className="divide-y overflow-hidden rounded-xl border">
          <Row href="/profile" icon={UserRoundIcon} label="Your profile" detail="Name, colour and password" />
          <Row href="/settings" icon={SettingsIcon} label="Household settings" detail={household.name} />
        </ul>
      </Group>

      <Group title="Theme">
        <ThemeChoice />
      </Group>

      <SignOutRow />
    </div>
  );
}
