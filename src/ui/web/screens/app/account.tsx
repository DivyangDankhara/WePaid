import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRightIcon, HousePlusIcon, ReceiptTextIcon, SettingsIcon, SlidersHorizontalIcon, UserRoundIcon, WalletIcon } from "lucide-react";
import { ThemeChoice, SignOutRow } from "@/ui/web/components/app/account-controls";
import { MemberAvatar } from "@/ui/web/components/app/member-avatar";
import { MEMBER_COLORS } from "@wepaid/core/domain/constants";
import { formatMoney } from "@wepaid/core/domain/money";
import { app } from "@/interface/app";
import { requirePersonal } from "@/interface/web/session";

export const metadata: Metadata = { title: "Me" };

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="px-1 text-base font-medium">{title}</h2>
      {children}
    </section>
  );
}

function Row({ href, icon: Icon, label, detail }: { href: string; icon: typeof WalletIcon; label: string; detail?: string }) {
  return (
    <li>
      <Link href={href} className="flex min-h-12 items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/50 focus-visible:-outline-offset-2 touch:min-h-14">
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
  // Without a household you are your account name, in the first colour (as in the app shell).
  const name = member?.displayName ?? user.name;
  const color = member?.color ?? MEMBER_COLORS[0];
  const { monthTotal, overall } = await app.summaries.personal(ctx);
  const spent = formatMoney(monthTotal, profile.currency);
  const spending = overall.budget ? `${spent} of ${formatMoney(overall.budget, profile.currency)} this month` : `${spent} this month`;

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-6 py-4">
      <h1 className="sr-only">Me</h1>
      <Link href="/profile" className="flex items-center gap-4 rounded-xl bg-card p-4 ring-1 ring-foreground/10 transition-colors hover:bg-muted/50">
        <MemberAvatar name={name} color={color} size="lg" />
        <span className="min-w-0 flex-1">
          <span className="sr-only">Your profile: </span>
          <span className="block truncate text-lg font-semibold" title={name}>{name}</span>
          <span className="block truncate text-sm text-muted-foreground">{user.email}</span>
        </span>
        <ChevronRightIcon className="size-5 shrink-0 text-muted-foreground" />
      </Link>

      <Group title="Your money">
        <ul className="divide-y overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10">
          <Row href="/me" icon={WalletIcon} label="Your spending" detail={spending} />
          <Row href="/me/expenses" icon={ReceiptTextIcon} label="My expenses" detail="Only you can see these" />
          <Row href="/me/categories" icon={SlidersHorizontalIcon} label="Categories & budgets" />
        </ul>
      </Group>

      <Group title="Account">
        <ul className="divide-y overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10">
          <Row href="/profile" icon={UserRoundIcon} label="Your profile" detail={household ? "Name, colour and password" : "Name and password"} />
          {household ? (
            <Row href="/settings" icon={SettingsIcon} label="Household settings" detail={household.name} />
          ) : (
            <Row href="/onboarding" icon={HousePlusIcon} label="Start or join a household" detail="You are not in one right now" />
          )}
        </ul>
      </Group>

      <Group title="Theme">
        <ThemeChoice />
      </Group>

      <SignOutRow />
    </div>
  );
}
