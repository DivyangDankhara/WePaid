# Sharehold — Product Strategy Review

## 1. The idea, restated
Sharehold is a household ledger organised around *assets*, not *debts*. Every rupee is tagged to a shared thing (Car, Kitchen, Geyser) and a payer; nothing is ever split or settled. Two views fall out: per-item ("what has the Baleno cost us this year, and per month since we bought it") and per-person ("who has put in more than an equal share, pro-rated by days present"). A private personal ledger with budget pacing sits alongside, and "total out of pocket" = personal + what you paid into the household. Self-hosted SQLite, phone-first PWA, INR-native.

## 2. Who it is for (ranked)
1. Indian multi-earner family under one roof with 1–2 vehicles and shared appliances. Best fit.
2. Couples with separate accounts who want one car/kitchen picture. Pro-rating irrelevant.
3. Long-tenure flatmates. Medium fit: they do settle at move-out and share unequally.
4. Self-hosting hobbyists — a distribution channel, not a need.
Not for: trips/one-off groups, flatmates with unequal use, anyone who needs money to move, a single person (personal ledger gated behind household membership — requirePersonal() calls requireMember(), contradicting the schema comment "independent of any household").

## 3. Jobs-to-be-done
Nailed: what has the car cost us (item page); who has been carrying the house (People cards + matrix — best screen); fast capture (3 taps credible); data ownership.
Half-done:
- Recurring costs (insurance, EMI, maid, LPG) manual → cost-of-ownership systematically low.
- Cost of ownership = (purchase + running)/months falls every month, ignores resale; "₹26,402 / month" reads alarming without ₹/km or amortisation horizon.
- Departures distort all-time fairness: people/page.tsx passes only active members to memberTotals, but departed members' payments stay in total, so remaining deltas sum to −departedPaid forever.
- "Whoever is behind pays next" asserted, not operationalised — no "Priya is up next" nudge in Add Expense.
- Kitchen/groceries (48% of demo spend) is a category wearing an item costume; purchase price meaningless.

## 4. No splits / no settle-up
For: household is perpetual; settling is corrosive within family; equal share keeps 3 taps; the ledger is the point.
Against: surfaces a grievance ("Priya −₹2,651 behind", red, home screen) with no resolution path; equal share is a value judgement (income disparity, unequal use).
Verdict: defensible wedge for segment 1 IF you add (a) "up next" payer suggestion, (b) optional "record a transfer" that resets deltas. Never add per-expense splits.
Pro-rating understandable? Mostly. Fix: paise precision (₹81,875.64) makes fairness look like accounting — round to rupees; the "if you paid for it, you were there" presence heuristic silently changes shares on backfill with no UI explanation.

## 5. Strengths and risks
Strengths: deterministic tested stats core; design above hobby level; personal pacing screen is the habit-forming daily-open; landing pains copy is sharp.
Risks:
- Adoption: home-Wi-Fi path can't serve the petrol-pump use case; PWA install needs secure context — http://192.168.x.x won't install on Android Chrome. First-run story must be Vercel+Turso or Tailscale.
- Trust: updateExpense/deleteExpense check only householdId — any member can silently edit/delete anyone's payment, no history.
- Personal-ledger privacy is app-level only; host can read the SQLite. Say "no one else in the app can see it."
- Auth: no email → no password reset; no verification → anyone with code joins under any name.
- Churn: one household per account; leaving kills personal-ledger access; departures skew deltas.

## 6. Assumptions to validate
1. Do 2+ people pay for the same item within a month? 2. Does the red "behind" badge make people pay next or stop opening? 3. Can 7/10 explain "here 46% of it"? 4. Log at pump vs backfill weekly? 5. Is "₹26,402/month incl. purchase" useful or misleading? 6. Does personal ledger drive daily opens? 7. Fraction reaching 2 members + 10 expenses in 14 days, by deploy path? 8. Item-first natural for groceries?

## 7. Landing copy
Headline shrinks product to a car app; subhead vague; "Not another Splitwise" pre-loads the settle-up objection — move below fold.
Alternatives: (1) "What the car, the kitchen and the geyser cost — and who's been carrying them." (2) "A ledger for the house, not the trip. Every rupee tagged to the thing it kept running." (3) "Your household's shared things, their running cost, and who's ahead — without ever splitting a bill."

## 8. Next 90 days
- One-click Vercel+Turso default; track time-to-second-member.
- "Up next" payer nudge + "record a transfer"; round fairness to whole rupees.
- Recurring expenses (insurance, EMI, LPG).
- Expense edit history visible.
- Ten interviews with joint families on the red "behind" badge and Kitchen-as-item; consider a consumables item type.
