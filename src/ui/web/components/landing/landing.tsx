import Link from "next/link";
import {
  ArrowRightIcon,
  BoxesIcon,
  CheckIcon,
  DatabaseIcon,
  KeyRoundIcon,
  MinusIcon,
  ReceiptTextIcon,
  ScaleIcon,
  SmartphoneIcon,
  TrendingUpIcon,
  UsersIcon,
  WalletIcon,
} from "lucide-react";
import { Logo } from "@/ui/web/components/app/logo";
import { Button } from "@/ui/web/components/ui/button";
import { AddExpensePreview, DashboardPreview, ItemStatsPreview } from "./preview";

const PAINS = [
  {
    quote: "One month I fill the car, next month someone else does.",
    point: "Nobody can say what the car has actually cost this year.",
  },
  {
    quote: "The geyser got repaired twice. Or was it three times?",
    point: "Spend on the things you share leaks through everyone's UPI history.",
  },
  {
    quote: "I feel like I have been paying for more lately.",
    point: "Nobody knows who has put more into the household overall.",
  },
];

const FEATURES = [
  {
    icon: BoxesIcon,
    title: "Things come first",
    body: "Car, bike, kitchen, geyser, washing machine — every expense is tagged to one of them. Pseudo-items like “Kitchen” cover groceries and gas too.",
  },
  {
    icon: TrendingUpIcon,
    title: "Cost of ownership",
    body: "Add what you paid for it and when. Sharehold turns running costs into a per-month figure since purchase, plus a 12-month trend.",
  },
  {
    icon: ScaleIcon,
    title: "Who has paid in, fairly",
    body: "Everyone shares everything equally. See who is ahead or behind — with shares pro-rated for people who joined part-way through.",
  },
  {
    icon: UsersIcon,
    title: "Invite-only households",
    body: "Each person has their own login. Create a household, share the 8-character code, done. Owners manage members.",
  },
  {
    icon: SmartphoneIcon,
    title: "Made for the petrol pump",
    body: "Installs to your home screen. Amount, tap the car, tap Fuel, done — the item you used last is already under your thumb.",
  },
  {
    icon: WalletIcon,
    title: "Your own spending, too",
    body: "A private personal ledger beside the shared one: categories, monthly budgets with left-to-spend pacing, and one total that adds what you paid into the household.",
  },
  {
    icon: DatabaseIcon,
    title: "Your data, one file",
    body: "A single SQLite file on a machine you control — run it at home, in Docker, or on a free cloud tier. Open source, no subscription.",
  },
];

const COMPARE: { row: string; split: React.ReactNode; share: React.ReactNode }[] = [
  { row: "What an expense is attached to", split: "A group of people", share: "A shared thing — and the person who paid" },
  { row: "The question it answers", split: "Who owes whom?", share: "What did the car cost, and who has been paying?" },
  { row: "Settling up", split: "Required, every time", share: <><MinusIcon className="inline size-3.5" /> None — whoever is behind pays for the next thing</> },
  { row: "Per-item history", split: <MinusIcon className="inline size-3.5" />, share: <><CheckIcon className="inline size-3.5 text-positive" /> Month, year, all-time, cost of ownership</> },
  { row: "Per-person totals", split: <><CheckIcon className="inline size-3.5 text-positive" /> Balances</>, share: <><CheckIcon className="inline size-3.5 text-positive" /> Paid vs share, per item</> },
];

const FAQ = [
  {
    q: "So nobody ever settles up?",
    a: "Right. A household is not a trip with friends — it runs forever. Sharehold shows who is ahead and who is behind, and the household evens out naturally when whoever is behind picks up the next few bills. If you ever want to square it, the numbers are right there.",
  },
  {
    q: "What if only two of us use the bike?",
    a: "In v1 every item is shared by the whole household, on purpose — it keeps entry to three taps. Per-expense splits are on the roadmap; the data model already supports them.",
  },
  {
    q: "Can I track my own spending too?",
    a: "Yes. Every member has a private personal ledger — coffee, commute, subscriptions — with categories and optional monthly budgets. Nobody else in the household can see it, and it never counts toward household totals. Your personal dashboard also shows what you paid into the household, so you get one real out-of-pocket number.",
  },
  {
    q: "Where does the data live?",
    a: "In one SQLite file. Run Sharehold on any always-on machine at home, in Docker, or deploy to Vercel with a free Turso database — the same code, one environment variable.",
  },
  {
    q: "Does it work in my currency?",
    a: "Defaults to INR with lakh grouping (₹1,50,000). Switch to USD, EUR, GBP, AED, AUD, CAD, SGD or JPY in settings.",
  },
];

export function Landing() {
  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      {/* Nav */}
      <header className="sticky top-0 z-40 border-b border-transparent bg-background/80 backdrop-blur supports-[backdrop-filter]:bg-background/60" style={{ paddingTop: "var(--safe-top)" }}>
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-5 sm:px-8">
          <Link href="/" aria-label="Sharehold home">
            <Logo />
          </Link>
          <nav className="hidden items-center gap-6 text-sm text-muted-foreground md:flex">
            <a href="#how" className="hover:text-foreground">How it works</a>
            <a href="#features" className="hover:text-foreground">Features</a>
            <a href="#compare" className="hover:text-foreground">vs. Splitwise</a>
            <a href="#faq" className="hover:text-foreground">FAQ</a>
          </nav>
          <div className="flex items-center gap-2">
            <Button variant="ghost" render={<Link href="/login" />}>
              Sign in
            </Button>
            <Button render={<Link href="/signup" />}>
              Get started
            </Button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero */}
        <section className="relative overflow-hidden">
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[38rem]"
            style={{
              background:
                "radial-gradient(60rem 28rem at 70% -10%, var(--brand-soft), transparent 70%), radial-gradient(40rem 20rem at 10% 10%, color-mix(in oklch, var(--brand-soft) 60%, transparent), transparent 70%)",
            }}
          />
          <div className="mx-auto grid w-full max-w-6xl items-center gap-12 px-5 pt-14 pb-20 sm:px-8 lg:grid-cols-[1.05fr_1fr] lg:gap-10 lg:pt-24 lg:pb-28">
            <div className="max-w-xl">
              <span className="inline-flex items-center gap-2 rounded-full border bg-background/70 px-3 py-1 text-xs font-medium text-muted-foreground">
                <span className="size-1.5 rounded-full bg-brand" /> Household spending, by the things you share
              </span>
              <h1 className="mt-5 text-4xl font-semibold tracking-tight text-balance sm:text-5xl lg:text-6xl">
                Know what the car really costs. And who has been paying for it.
              </h1>
              <p className="mt-5 text-lg text-pretty text-muted-foreground">
                Sharehold is a household ledger where the things you share come first. The car, the bike, the kitchen, the geyser:
                tag every rupee to a thing and a person, and the whole household finally adds up.
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Button size="lg" render={<Link href="/signup" />}>
                  Start your household <ArrowRightIcon data-icon="inline-end" />
                </Button>
                <Button size="lg" variant="outline" render={<Link href="/login" />}>
                  Sign in
                </Button>
              </div>
              <p className="mt-4 text-sm text-muted-foreground">Free and open source · your data stays in one file you control.</p>
            </div>
            <div className="relative">
              <DashboardPreview className="lg:rotate-[-1deg] lg:transition-transform lg:hover:rotate-0" />
            </div>
          </div>
        </section>

        {/* Pains */}
        <section className="border-y bg-muted/30">
          <div className="mx-auto grid w-full max-w-6xl gap-6 px-5 py-14 sm:px-8 md:grid-cols-3">
            {PAINS.map((p) => (
              <figure key={p.quote} className="flex flex-col gap-3">
                <blockquote className="text-lg font-medium tracking-tight text-balance">“{p.quote}”</blockquote>
                <figcaption className="text-sm text-muted-foreground">{p.point}</figcaption>
              </figure>
            ))}
          </div>
        </section>

        {/* How it works */}
        <section id="how" className="mx-auto w-full max-w-6xl px-5 py-20 sm:px-8 lg:py-28">
          <div className="max-w-2xl">
            <h2 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">Three taps at the pump. Real answers at the end of the month.</h2>
            <p className="mt-3 text-muted-foreground">Setting up takes two minutes; recording spend takes less than a UPI payment.</p>
          </div>
          <ol className="mt-12 grid gap-10 lg:grid-cols-3 lg:gap-8">
            <li className="flex flex-col gap-4">
              <StepBadge n={1} />
              <h3 className="text-lg font-semibold tracking-tight">Add the things you share</h3>
              <p className="text-sm text-muted-foreground">Vehicles, appliances, spaces like the kitchen — anything the household spends on together. Give each an emoji and, if you like, what it cost to buy.</p>
              <div className="mt-auto grid grid-cols-4 gap-2 rounded-2xl border bg-background p-3 shadow-lg ring-1 ring-foreground/5" aria-hidden>
                {["🚗 Car", "🏍️ Bike", "🍳 Kitchen", "🚿 Geyser", "🫧 Washer", "❄️ Fridge", "📺 TV", "🌿 Garden"].map((c) => (
                  <span key={c} className="flex flex-col items-center gap-1 rounded-lg bg-card p-2 text-[10px] font-medium ring-1 ring-foreground/10">
                    <span className="text-lg leading-none">{c.split(" ")[0]}</span>
                    {c.split(" ")[1]}
                  </span>
                ))}
              </div>
            </li>
            <li className="flex flex-col gap-4">
              <StepBadge n={2} />
              <h3 className="text-lg font-semibold tracking-tight">Log spend against a thing</h3>
              <p className="text-sm text-muted-foreground">Amount, tap the item, tap a label, done. Who paid defaults to you; the item you used last is already first in line.</p>
              <AddExpensePreview className="mt-auto" />
            </li>
            <li className="flex flex-col gap-4">
              <StepBadge n={3} />
              <h3 className="text-lg font-semibold tracking-tight">See what things cost — and who paid</h3>
              <p className="text-sm text-muted-foreground">Every item gets its own page: this month, this year, all time, cost of ownership. Every person gets paid-vs-share and a per-item breakdown.</p>
              <ItemStatsPreview className="mt-auto" />
            </li>
          </ol>
        </section>

        {/* Features */}
        <section id="features" className="border-y bg-muted/30">
          <div className="mx-auto w-full max-w-6xl px-5 py-20 sm:px-8 lg:py-28">
            <div className="max-w-2xl">
              <h2 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">Built around the questions a household actually asks.</h2>
            </div>
            <ul className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map(({ icon: Icon, title, body }) => (
                <li key={title} className="flex flex-col gap-3 rounded-2xl bg-background p-5 ring-1 ring-foreground/10">
                  <span className="inline-flex size-9 items-center justify-center rounded-lg bg-brand-soft text-brand">
                    <Icon className="size-4.5" />
                  </span>
                  <h3 className="font-semibold tracking-tight">{title}</h3>
                  <p className="text-sm text-muted-foreground">{body}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Compare */}
        <section id="compare" className="mx-auto w-full max-w-6xl px-5 py-20 sm:px-8 lg:py-28">
          <div className="max-w-2xl">
            <h2 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">Not another Splitwise.</h2>
            <p className="mt-3 text-muted-foreground">
              Splitting apps model people who owe people. That is right for a trip. A household is different: the money goes into
              things you keep, forever, and what you want to know is what those things cost.
            </p>
          </div>
          <div className="mt-10 overflow-x-auto rounded-2xl ring-1 ring-foreground/10">
            <table className="w-full min-w-[40rem] text-sm">
              <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-medium" />
                  <th className="px-4 py-3 font-medium">Splitting apps</th>
                  <th className="px-4 py-3 font-medium text-foreground">
                    <span className="inline-flex items-center gap-2">
                      <Logo withText={false} /> Sharehold
                    </span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {COMPARE.map((r) => (
                  <tr key={r.row}>
                    <th scope="row" className="px-4 py-3 text-left font-medium">{r.row}</th>
                    <td className="px-4 py-3 text-muted-foreground">{r.split}</td>
                    <td className="px-4 py-3">{r.share}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="border-t bg-muted/30">
          <div className="mx-auto grid w-full max-w-6xl gap-10 px-5 py-20 sm:px-8 lg:grid-cols-[1fr_2fr] lg:py-28">
            <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">Questions</h2>
            <dl className="divide-y">
              {FAQ.map((f) => (
                <div key={f.q} className="py-5 first:pt-0 last:pb-0">
                  <dt className="font-medium tracking-tight">{f.q}</dt>
                  <dd className="mt-2 text-sm text-muted-foreground">{f.a}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        {/* CTA */}
        <section className="mx-auto w-full max-w-6xl px-5 py-20 sm:px-8 lg:py-28">
          <div className="relative overflow-hidden rounded-3xl bg-foreground px-6 py-14 text-center text-background sm:px-12">
            <div
              aria-hidden
              className="pointer-events-none absolute inset-0"
              style={{ background: "radial-gradient(40rem 16rem at 50% 120%, color-mix(in oklch, var(--brand) 55%, transparent), transparent 70%)" }}
            />
            <div className="relative">
              <h2 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">Start with the car.</h2>
              <p className="mx-auto mt-3 max-w-md text-background/70">
                Add it, log the next tank of petrol, and share the invite code with whoever paid for the last one.
              </p>
              <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
                <Button size="lg" variant="secondary" render={<Link href="/signup" />}>
                  Create your household <ArrowRightIcon data-icon="inline-end" />
                </Button>
                <Button size="lg" variant="ghost" className="text-background hover:bg-background/10 hover:text-background" render={<Link href="/login" />}>
                  <KeyRoundIcon data-icon="inline-start" /> I have an invite code
                </Button>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t">
        <div className="mx-auto flex w-full max-w-6xl flex-col items-start justify-between gap-4 px-5 py-8 text-sm text-muted-foreground sm:flex-row sm:items-center sm:px-8">
          <Logo />
          <p className="inline-flex items-center gap-1.5">
            <ReceiptTextIcon className="size-3.5" /> Every shared thing, every rupee, everyone.
          </p>
          <nav className="flex gap-5">
            <Link href="/login" className="hover:text-foreground">Sign in</Link>
            <Link href="/signup" className="hover:text-foreground">Create account</Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}

function StepBadge({ n }: { n: number }) {
  return (
    <span className="inline-flex size-8 items-center justify-center rounded-full bg-brand text-sm font-semibold text-white">{n}</span>
  );
}
