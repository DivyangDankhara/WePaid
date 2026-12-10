import Link from "next/link";
import {
  ArrowRightIcon,
  BoxesIcon,
  CheckIcon,
  CoinsIcon,
  DatabaseIcon,
  KeyRoundIcon,
  LockIcon,
  MinusIcon,
  ScaleIcon,
  SmartphoneIcon,
  TrendingUpIcon,
  UsersIcon,
} from "lucide-react";
import { Logo } from "@/ui/web/components/app/logo";
import { Button } from "@/ui/web/components/ui/button";
import {
  AddExpensePreview,
  FriendsPreview,
  ItemStatsPreview,
  LedgerPreview,
  PeoplePreview,
  PersonalPreview,
  SpendByItemPreview,
} from "./preview";

/*
 * The page is built from the questions a household actually asks. WePaid is
 * the answer to each one, so every section pairs a question with a piece of
 * the real UI rendered from the app's own components.
 */

const QUESTIONS = [
  {
    q: "What has the car cost us?",
    a: "Every shared thing gets its own page: this month, this year, all time — and cost of ownership since the day you bought it.",
    preview: ItemStatsPreview,
  },
  {
    q: "Who has been paying?",
    a: "What each person has paid, this month, this year and all time — overall and per thing. Nothing is split and nobody owes anybody: it is simply who has been carrying what.",
    preview: PeoplePreview,
  },
  {
    q: "Where did this month go?",
    a: "Not “Groceries” and “Misc” — the kitchen, the bike, the geyser. The things you keep, ranked by what they took.",
    preview: SpendByItemPreview,
  },
];

const DETAILS = [
  { icon: BoxesIcon, title: "Things come first", body: "Every expense is tagged to a shared thing and the person who paid. “Kitchen” covers groceries and gas too." },
  {
    icon: ScaleIcon,
    title: "Nothing to split, nothing to settle",
    body: "Household spending belongs to the household. Nobody owes anybody: WePaid simply shows who paid for what, so everyone can see who has been carrying the bills.",
  },
  { icon: TrendingUpIcon, title: "Cost of ownership", body: "Add what you paid for it and when: running costs become a per-month figure plus a 12-month trend." },
  { icon: SmartphoneIcon, title: "Made for the petrol pump", body: "Installs to your home screen. Amount, tap the car, tap Fuel — the thing you used last is already first." },
  { icon: UsersIcon, title: "Invite-only households", body: "Everyone has their own login. Create a household, share the 8-character code, done." },
  { icon: DatabaseIcon, title: "Your data, one file", body: "A single SQLite file on a machine you control — at home, in Docker, or on a free cloud tier." },
];

const COMPARE: { row: string; split: React.ReactNode; wepaid: React.ReactNode }[] = [
  { row: "An expense belongs to", split: "A group of people", wepaid: "A shared thing — and whoever paid" },
  { row: "The question it answers", split: "Who owes whom?", wepaid: "What did the car cost, and who paid?" },
  { row: "Settling up at home", split: "Required, every time", wepaid: <><MinusIcon className="inline size-3.5" /> Never — nobody owes anybody</> },
  { row: "Only some of you used it", split: <><CheckIcon className="inline size-3.5 text-positive" /> Split it</>, wepaid: <><CheckIcon className="inline size-3.5 text-positive" /> Note who it was for</> },
  { row: "Per-thing history", split: <MinusIcon className="inline size-3.5" />, wepaid: <><CheckIcon className="inline size-3.5 text-positive" /> Month, year, all time, cost of ownership</> },
  { row: "Per-person totals", split: <><CheckIcon className="inline size-3.5 text-positive" /> Balances</>, wepaid: <><CheckIcon className="inline size-3.5 text-positive" /> Paid vs share, per thing</> },
  { row: "Your own spending", split: <MinusIcon className="inline size-3.5" />, wepaid: <><CheckIcon className="inline size-3.5 text-positive" /> A private ledger with budgets</> },
  {
    row: "Trips and friends",
    split: <><CheckIcon className="inline size-3.5 text-positive" /> Splits and settle-up</>,
    wepaid: <><CheckIcon className="inline size-3.5 text-positive" /> Splits, groups and settle-up — kept out of the house’s numbers</>,
  },
];

const FAQ = [
  {
    q: "So nobody ever settles up?",
    a: "Not in the household. A household is not a trip with friends — it runs forever, and nothing in it is split or owed. WePaid shows what each person has paid, so if someone has been carrying the bills, everyone can see it.",
  },
  {
    q: "What if only two of us use the bike?",
    a: "Add it to the bike as usual, and note who it was for if you like. It counts as household spending either way — nothing is split — and the bike’s page shows exactly what it has cost.",
  },
  {
    q: "Can I split things with friends outside the house?",
    a: "Yes — that’s the friends ledger. Add friends by email, split a dinner or a trip equally or by exact amounts, keep a group for the trip, and record it when someone pays you back. Only the people on an expense can see it, and it never touches household totals, even when everyone on it lives with you.",
  },
  {
    q: "Can the rest of the house see my personal spending?",
    a: "No. Your personal ledger is private to your login and never counts toward household totals. It does show what you paid into the household, so you get one honest out-of-pocket number.",
  },
  {
    q: "Where does the data live?",
    a: "In one SQLite file. Run WePaid on any always-on machine at home, in Docker, or deploy to Vercel with a free Turso database — the same code, one environment variable.",
  },
  {
    q: "Does it work in my currency?",
    a: "Pick one when you create the household: INR with lakh grouping (₹1,50,000), USD, EUR, GBP, AED, AUD, CAD, SGD or JPY. Your personal ledger, and each expense you split with friends, can use its own.",
  },
  {
    q: "Is there a mobile app?",
    a: "The web app installs to your phone today. The backend already speaks a documented REST API with bearer tokens, so native Android and iOS apps talk to the same household.",
  },
];

export function Landing() {
  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      <header
        className="sticky top-0 z-40 border-b border-transparent bg-background/80 backdrop-blur supports-[backdrop-filter]:bg-background/60"
        style={{ paddingTop: "var(--safe-top)" }}
      >
        {/* Under 360px (400% zoom, wide text spacing) the gutter, gap and button padding tighten so the
            two buttons still fit beside the logo. */}
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-2 pl-[max(1.25rem,var(--safe-left))] pr-[max(1.25rem,var(--safe-right))] max-[359px]:pl-[max(1rem,var(--safe-left))] max-[359px]:pr-[max(1rem,var(--safe-right))] sm:pl-[max(2rem,var(--safe-left))] sm:pr-[max(2rem,var(--safe-right))]">
          <Link href="/" aria-label="WePaid home" className="touch:inline-flex touch:min-h-11 touch:items-center">
            {/* Under 360px the mark stands alone (the link is still named "WePaid home"). */}
            <Logo className="max-[359px]:[&>span:last-child]:sr-only" />
          </Link>
          <nav aria-label="Primary" className="hidden items-center gap-6 text-sm text-muted-foreground md:flex">
            <a href="#answers" className="hover:text-foreground touch:inline-flex touch:min-h-11 touch:items-center">What it answers</a>
            <a href="#how" className="hover:text-foreground touch:inline-flex touch:min-h-11 touch:items-center">How it works</a>
            <a href="#friends" className="hover:text-foreground touch:inline-flex touch:min-h-11 touch:items-center">Friends</a>
            <a href="#compare" className="hover:text-foreground touch:inline-flex touch:min-h-11 touch:items-center">vs. splitting</a>
            <a href="#faq" className="hover:text-foreground touch:inline-flex touch:min-h-11 touch:items-center">FAQ</a>
          </nav>
          <div className="flex items-center gap-1 min-[360px]:gap-2">
            <Button variant="ghost" className="max-[359px]:px-2" render={<Link href="/login" />}>
              Sign in
            </Button>
            <Button className="max-[359px]:px-2" render={<Link href="/signup" />}>Get started</Button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero — the question, and the sentence the product is named after */}
        <section className="relative overflow-hidden">
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[40rem]"
            style={{
              background:
                "radial-gradient(56rem 26rem at 78% -8%, var(--brand-soft), transparent 70%), radial-gradient(36rem 18rem at 8% 12%, color-mix(in oklch, var(--brand-soft) 55%, transparent), transparent 70%)",
            }}
          />
          <div className="mx-auto grid grid-cols-1 w-full max-w-6xl items-center gap-12 pl-[max(1.25rem,var(--safe-left))] pr-[max(1.25rem,var(--safe-right))] pt-14 pb-20 sm:pl-[max(2rem,var(--safe-left))] sm:pr-[max(2rem,var(--safe-right))] lg:grid-cols-[1.1fr_1fr] lg:gap-14 lg:pt-24 lg:pb-28">
            <div className="max-w-xl">
              <span className="inline-flex items-center gap-2 rounded-full border bg-background/70 px-3 py-1 text-xs font-medium text-muted-foreground">
                <span className="size-1.5 rounded-full bg-brand" /> The household ledger where things come first
              </span>
              <h1 className="mt-5 text-4xl font-semibold tracking-tight text-balance sm:text-5xl lg:text-6xl">
                Who <span className="text-brand underline decoration-brand/40 decoration-4 underline-offset-[6px]">paid</span> for the car
                this year?
              </h1>
              <p className="mt-5 text-lg text-pretty text-muted-foreground">
                WePaid tags every household expense to a shared thing and the person who paid — the car, the kitchen, the geyser. Nothing
                is split and nobody settles up: everyone just sees who paid for what. Answers the whole house can see.
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Button size="lg" render={<Link href="/signup" />}>
                  Start your household <ArrowRightIcon data-icon="inline-end" />
                </Button>
                <Button size="lg" variant="outline" render={<Link href="/login" />}>
                  Sign in
                </Button>
              </div>
              <ul className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted-foreground">
                {["Free to run yourself", "One file you control", "Installs on your phone"].map((t) => (
                  <li key={t} className="inline-flex items-center gap-1.5">
                    <CheckIcon className="size-3.5 text-positive" /> {t}
                  </li>
                ))}
              </ul>
            </div>
            <LedgerPreview className="lg:rotate-[-1deg] lg:transition-transform lg:hover:rotate-0" />
          </div>
        </section>

        {/* The three questions */}
        <section id="answers" className="border-y bg-muted/30">
          <div className="mx-auto w-full max-w-6xl pl-[max(1.25rem,var(--safe-left))] pr-[max(1.25rem,var(--safe-right))] py-20 sm:pl-[max(2rem,var(--safe-left))] sm:pr-[max(2rem,var(--safe-right))] lg:py-28">
            <div className="max-w-2xl">
              <p className="text-sm font-medium text-brand-ink">What it answers</p>
              <h2 className="mt-2 text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
                Three questions every household asks. Nobody could answer them — until now.
              </h2>
              <p className="mt-3 text-muted-foreground">
                Spend on the things you share leaks through everyone’s UPI history. WePaid puts it back in one place, organised the way you
                actually think about it.
              </p>
            </div>
            <ol className="mt-12 grid grid-cols-1 gap-6 lg:grid-cols-3">
              {QUESTIONS.map(({ q, a, preview: Preview }, i) => (
                <li key={q} className="flex flex-col gap-4">
                  <div>
                    <span className="text-xs font-medium text-muted-foreground">0{i + 1}</span>
                    <h3 className="mt-1 text-xl font-semibold tracking-tight text-balance">{q}</h3>
                    <p className="mt-2 text-sm text-muted-foreground">{a}</p>
                  </div>
                  <Preview className="mt-auto" />
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* How it works */}
        <section id="how" className="mx-auto w-full max-w-6xl pl-[max(1.25rem,var(--safe-left))] pr-[max(1.25rem,var(--safe-right))] py-20 sm:pl-[max(2rem,var(--safe-left))] sm:pr-[max(2rem,var(--safe-right))] lg:py-28">
          <div className="max-w-2xl">
            <p className="text-sm font-medium text-brand-ink">How it works</p>
            <h2 className="mt-2 text-3xl font-semibold tracking-tight text-balance sm:text-4xl">Three taps at the pump. Real answers at the end of the month.</h2>
            <p className="mt-3 text-muted-foreground">Setting up takes two minutes; recording spend takes less than the UPI payment did.</p>
          </div>
          <ol className="mt-12 grid grid-cols-1 gap-10 lg:grid-cols-3 lg:gap-8">
            <li className="flex flex-col gap-4">
              <StepBadge n={1} />
              <h3 className="text-lg font-semibold tracking-tight">Add the things you share</h3>
              <p className="text-sm text-muted-foreground">
                Vehicles, appliances, spaces like the kitchen — anything the house spends on together. Give each an emoji and, if you like,
                what it cost to buy.
              </p>
              <div className="mt-auto grid grid-cols-4 gap-2 rounded-2xl border bg-background p-3 shadow-lg ring-1 ring-foreground/5" aria-hidden>
                {["🚗 Car", "🏍️ Bike", "🍳 Kitchen", "🚿 Geyser", "🫧 Washer", "❄️ Fridge", "📺 TV", "🌿 Garden"].map((c) => (
                  <span key={c} className="flex flex-col items-center gap-1 rounded-lg bg-card p-2 text-xs font-medium ring-1 ring-foreground/10">
                    <span className="text-lg leading-none">{c.split(" ")[0]}</span>
                    {c.split(" ")[1]}
                  </span>
                ))}
              </div>
            </li>
            <li className="flex flex-col gap-4">
              <StepBadge n={2} />
              <h3 className="text-lg font-semibold tracking-tight">Log it against a thing</h3>
              <p className="text-sm text-muted-foreground">
                Amount, tap the item, tap a label, done. Who paid defaults to you; the thing you used last is already first in line.
              </p>
              <AddExpensePreview className="mt-auto" />
            </li>
            <li className="flex flex-col gap-4">
              <StepBadge n={3} />
              <h3 className="text-lg font-semibold tracking-tight">Read the answers together</h3>
              <p className="text-sm text-muted-foreground">
                Everyone in the household sees the same ledger: what each thing cost, who paid for it, and how much each person has put in. No
                reconciling, no awkward reminders.
              </p>
              <ul className="mt-auto flex flex-col gap-2 rounded-2xl border bg-background p-4 text-sm shadow-lg ring-1 ring-foreground/5" aria-hidden>
                {[
                  ["🚗", "Car this year", "₹94,292"],
                  ["🍳", "Kitchen this month", "₹8,534"],
                  ["👥", "Sam paid this month", "₹8,229"],
                  ["📈", "Geyser since purchase", "₹1,140 a month"],
                ].map(([e, l, v]) => (
                  <li key={l} className="flex items-center gap-2.5">
                    <span className="w-5 text-center">{e}</span>
                    <span className="flex-1 text-muted-foreground">{l}</span>
                    <span className="tnum font-semibold">{v}</span>
                  </li>
                ))}
              </ul>
            </li>
          </ol>
        </section>

        {/* Personal ledger */}
        <section className="border-y bg-muted/30">
          <div className="mx-auto grid grid-cols-1 w-full max-w-6xl items-center gap-12 pl-[max(1.25rem,var(--safe-left))] pr-[max(1.25rem,var(--safe-right))] py-20 sm:pl-[max(2rem,var(--safe-left))] sm:pr-[max(2rem,var(--safe-right))] lg:grid-cols-2 lg:py-28">
            <div className="max-w-xl">
              <p className="text-sm font-medium text-brand-ink">And your own money</p>
              <h2 className="mt-2 text-3xl font-semibold tracking-tight text-balance sm:text-4xl">Your own spending, privately. Beside the shared one.</h2>
              <p className="mt-3 text-muted-foreground">
                Coffee, commute, subscriptions — every member gets a personal ledger nobody else in the house can see. Categories, monthly budgets,
                and left-to-spend pacing that tells you whether you are on track before the month is over.
              </p>
              <ul className="mt-6 flex flex-col gap-3 text-sm">
                {[
                  [LockIcon, "Private to your login; never counted in household totals"],
                  [CoinsIcon, "One honest out-of-pocket number: personal + what you paid into the house"],
                  [TrendingUpIcon, "Per-category budgets with on-track / trending-over / over states"],
                ].map(([Icon, t]) => {
                  const I = Icon as typeof LockIcon;
                  return (
                    <li key={t as string} className="flex items-start gap-2.5">
                      <span className="mt-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-md bg-brand-soft text-brand">
                        <I className="size-3.5" />
                      </span>
                      {t as string}
                    </li>
                  );
                })}
              </ul>
            </div>
            <PersonalPreview />
          </div>
        </section>

        {/* Friends ledger */}
        <section id="friends" className="mx-auto grid grid-cols-1 w-full max-w-6xl items-center gap-12 pl-[max(1.25rem,var(--safe-left))] pr-[max(1.25rem,var(--safe-right))] py-20 sm:pl-[max(2rem,var(--safe-left))] sm:pr-[max(2rem,var(--safe-right))] lg:grid-cols-2 lg:py-28">
          <div className="max-w-xl lg:order-2">
            <p className="text-sm font-medium text-brand-ink">And the money between friends</p>
            <h2 className="mt-2 text-3xl font-semibold tracking-tight text-balance sm:text-4xl">Trips and dinners: split, then settled.</h2>
            <p className="mt-3 text-muted-foreground">
              Outside the house, money works the other way — someone pays, everyone owes, and you square up. So friends get their own
              ledger: add them by email, split equally or by exact amounts, keep a group for the Goa trip, and record it when someone pays
              you back.
            </p>
            <ul className="mt-6 flex flex-col gap-3 text-sm">
              {[
                [ScaleIcon, "Shares always add up to the total — equal splits are worked out to the paisa"],
                [UsersIcon, "Balances per friend, in each expense’s own currency, with settle-up"],
                [LockIcon, "Only the people on an expense see it; it never counts in household totals"],
              ].map(([Icon, t]) => {
                const I = Icon as typeof LockIcon;
                return (
                  <li key={t as string} className="flex items-start gap-2.5">
                    <span className="mt-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-md bg-brand-soft text-brand">
                      <I className="size-3.5" />
                    </span>
                    {t as string}
                  </li>
                );
              })}
            </ul>
          </div>
          <FriendsPreview className="lg:order-1" />
        </section>

        {/* Details */}
        <section className="mx-auto w-full max-w-6xl pl-[max(1.25rem,var(--safe-left))] pr-[max(1.25rem,var(--safe-right))] py-20 sm:pl-[max(2rem,var(--safe-left))] sm:pr-[max(2rem,var(--safe-right))] lg:py-28">
          <div className="max-w-2xl">
            <p className="text-sm font-medium text-brand-ink">The details</p>
            <h2 className="mt-2 text-3xl font-semibold tracking-tight text-balance sm:text-4xl">Small on purpose. Built for one household at a time.</h2>
          </div>
          <ul className="mt-12 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {DETAILS.map(({ icon: Icon, title, body }) => (
              <li key={title} className="flex flex-col gap-3 rounded-2xl bg-card p-5 ring-1 ring-foreground/10">
                <span className="inline-flex size-9 items-center justify-center rounded-lg bg-brand-soft text-brand">
                  <Icon className="size-4.5" />
                </span>
                <h3 className="font-semibold tracking-tight">{title}</h3>
                <p className="text-sm text-muted-foreground">{body}</p>
              </li>
            ))}
          </ul>
        </section>

        {/* Compare */}
        <section id="compare" className="border-y bg-muted/30">
          <div className="mx-auto w-full max-w-6xl pl-[max(1.25rem,var(--safe-left))] pr-[max(1.25rem,var(--safe-right))] py-20 sm:pl-[max(2rem,var(--safe-left))] sm:pr-[max(2rem,var(--safe-right))] lg:py-28">
            <div className="max-w-2xl">
              <p className="text-sm font-medium text-brand-ink">Why not just split?</p>
              <h2 className="mt-2 text-3xl font-semibold tracking-tight text-balance sm:text-4xl">Splitting apps model debts. A home has things.</h2>
              <p className="mt-3 text-muted-foreground">
                Splitwise-style apps are right for a trip: people owe people, then everyone settles. A household is different — the money goes
                into things you keep, forever, and what you want to know is what those things cost and who kept them running. For the trip,
                WePaid has a friends ledger that splits and settles — kept out of the house’s numbers.
              </p>
            </div>
            {/* Phones: one card per row, WePaid's answer first, so it is never the column pushed off-screen. */}
            <ul className="mt-10 flex flex-col gap-3 sm:hidden">
              {COMPARE.map((r) => (
                <li key={r.row} className="rounded-2xl bg-background p-4 text-sm ring-1 ring-foreground/10">
                  <div className="font-medium">{r.row}</div>
                  <div className="mt-2 flex gap-2">
                    <span className="w-24 shrink-0 font-medium">WePaid</span>
                    <span>{r.wepaid}</span>
                  </div>
                  <div className="mt-1 flex gap-2 text-muted-foreground">
                    <span className="w-24 shrink-0">Splitting apps</span>
                    <span>{r.split}</span>
                  </div>
                </li>
              ))}
            </ul>
            <div className="mt-10 hidden rounded-2xl bg-background ring-1 ring-foreground/10 sm:block">
              <table className="w-full text-sm">
                <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 font-medium">
                      <span className="sr-only">Question</span>
                    </th>
                    <th className="px-4 py-3 font-medium">Splitting apps</th>
                    <th className="px-4 py-3 font-medium text-foreground">
                      <span className="inline-flex items-center gap-2">
                        <Logo withText={false} /> WePaid
                      </span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {COMPARE.map((r) => (
                    <tr key={r.row}>
                      <th scope="row" className="px-4 py-3 text-left font-medium">{r.row}</th>
                      <td className="px-4 py-3 text-muted-foreground">{r.split}</td>
                      <td className="px-4 py-3">{r.wepaid}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="mx-auto grid grid-cols-1 w-full max-w-6xl gap-10 pl-[max(1.25rem,var(--safe-left))] pr-[max(1.25rem,var(--safe-right))] py-20 sm:pl-[max(2rem,var(--safe-left))] sm:pr-[max(2rem,var(--safe-right))] lg:grid-cols-[1fr_2fr] lg:py-28">
          <div>
            <p className="text-sm font-medium text-brand-ink">FAQ</p>
            <h2 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">Questions</h2>
          </div>
          <dl className="divide-y">
            {FAQ.map((f) => (
              <div key={f.q} className="py-5 first:pt-0 last:pb-0">
                <dt className="font-medium tracking-tight">{f.q}</dt>
                <dd className="mt-2 text-sm text-muted-foreground">{f.a}</dd>
              </div>
            ))}
          </dl>
        </section>

        {/* CTA */}
        <section className="mx-auto w-full max-w-6xl pl-[max(1.25rem,var(--safe-left))] pr-[max(1.25rem,var(--safe-right))] pb-20 sm:pl-[max(2rem,var(--safe-left))] sm:pr-[max(2rem,var(--safe-right))] lg:pb-28">
          {/* Dark: a card with a brand edge, not a near-white panel at the end of a dark page. */}
          <div className="relative overflow-hidden rounded-3xl bg-foreground px-6 py-14 text-center text-background ring-brand/30 sm:px-12 dark:bg-card dark:text-foreground dark:ring-1">
            <div
              aria-hidden
              className="pointer-events-none absolute inset-0"
              style={{ background: "radial-gradient(40rem 16rem at 50% 120%, color-mix(in oklch, var(--brand) 55%, transparent), transparent 70%)" }}
            />
            <div className="relative">
              <h2 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">Start with the car.</h2>
              <p className="mx-auto mt-3 max-w-md text-background/70 dark:text-muted-foreground">
                Add it, log the next tank of petrol, and send the invite code to whoever paid for the last one.
              </p>
              <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
                <Button size="lg" variant="secondary" className="dark:bg-primary dark:text-primary-foreground dark:hover:bg-primary/80" render={<Link href="/signup" />}>
                  Create your household <ArrowRightIcon data-icon="inline-end" />
                </Button>
                {/* Someone holding a code usually has no account yet: sign-up, then onboarding opens on "Join". */}
                <Button
                  size="lg"
                  variant="ghost"
                  className="text-background hover:bg-background/10 hover:text-background dark:text-foreground dark:hover:bg-muted dark:hover:text-foreground"
                  render={<Link href="/signup?join=1" />}
                >
                  <KeyRoundIcon data-icon="inline-start" /> I have an invite code
                </Button>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t">
        <div className="mx-auto flex w-full max-w-6xl flex-col items-start justify-between gap-4 pl-[max(1.25rem,var(--safe-left))] pr-[max(1.25rem,var(--safe-right))] py-8 text-sm text-muted-foreground sm:flex-row sm:items-center sm:pl-[max(2rem,var(--safe-left))] sm:pr-[max(2rem,var(--safe-right))]">
          <Logo />
          <p>Every shared thing. Every rupee. Everyone who paid.</p>
          <nav aria-label="Footer" className="flex gap-5">
            <Link href="/login" className="hover:text-foreground touch:inline-flex touch:min-h-11 touch:items-center">Sign in</Link>
            <Link href="/signup" className="hover:text-foreground touch:inline-flex touch:min-h-11 touch:items-center">Create account</Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}

function StepBadge({ n }: { n: number }) {
  return <span className="inline-flex size-8 items-center justify-center rounded-full bg-brand-soft text-sm font-semibold text-foreground">{n}</span>;
}
