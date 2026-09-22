# UX / IA audit

## 1. First-run journey — stall points
- Invitees sent to the wrong door: landing "I have an invite code" → /login; invitees have no account. Need /signup?code=… → onboarding Join tab pre-filled; nothing deep-links a code (/join/{code}).
- Invite step never surfaces: code lives only on /settings (mobile: avatar → Household). Empty dashboard doesn't mention inviting.
- Item form front-loaded (purchase price/date/notes before first rupee); landing on a zeroed item page reads as broken.
- One item at a time; landing shows a chip grid the app never offers.
Fixes: onboarding step 2 "What do you share?" multi-select chips; step 3 Invite with share-sheet + skip; after first item redirect to /expenses/new?item=…; setup checklist card on Home (item · first expense · invite); /join/{code}.

## 2. Navigation & IA
Desktop fine. Mobile tab order Home · Expenses · + · Me · People interleaves ledgers → reorder to Home · Expenses · + · People · Me. Context-aware "+" ok but LedgerSwitch is a Link → DISCARDS typed amount. Tablet header "Add" hard-codes /expenses/new (inconsistent with FAB). Dropping Items from tabs: correct. Household (invite/members) is buried on mobile → add a "Set up" row on Home (option A, recommended).

## 3. Add-expense flow
Common case = 4 taps + digits; defaulting item to most recent → 3. DEFECT: on mobile-new.png the primary "Add expense" button is occluded by the tab bar + FAB (only top edge visible); FAB still rendered on the form it opened. Native date shows "09/22/2026" vs lists "20 Sept". Chip grid at 8+ items pushes submit below fold. Fixes: hide BottomTabs on /expenses/new and /me/expenses/new; sticky submit bar with safe-bottom; date chips "Today · Yesterday · Pick…"; collapse chips past 6 with "More"; ledger switch preserves amount/date; after save go back to previous screen.

## 4. Comprehension
People: paise on fairness numbers is noise — round. "18% of 2026 so far · here 46% of it" cryptic. "ahead/behind" + red minus reads as debt. Rewrites: subtitle "What each person has paid, against an equal share of everything the household bought."; card "Equal share ₹81,876 · paid ₹2,203 more than that" / "less than that"; Priya "Joined 25 May · share counts only since then (46% of the year)"; footer "…₹81,876 each for a full year. Priya's share is smaller because she joined in May."; Home "₹5,919 each if split equally". DEFECT: mobile matrix cuts off "You" and "Total" columns with no scroll cue. Budget hint → "₹2,144 a day for the 8 days remaining".

## 5. Editing & lists
Sheet is right. Delete: toast with Undo instead of dialog. Four native selects wrap on mobile, no active-filter chips. Search total only matches labels while box says "labels and notes" → header total can disagree with list. Item page dumps 200 rows (~7,400px) — needs month grouping + "Show more". "Page N" meaningless → "Show older". Row tap only opens edit.

## 6. Consistency
Personal ledger has four names (Me/Personal/My expenses/Your personal spending) → "Personal" group, "Me" tab, "Personal expense" in buttons. Me header "Add expense" vs sidebar "Add personal expense". Sidebar "Household" opens page titled "12B Rosewood". "3 left" reads as remaining → "3 former". Icon-only buttons lack tooltips. Date formats inconsistent (20 Sept / 09/22/2026 / 22 Sept 2026). Mobile stat tiles asymmetric. Current-month bar shade has no legend.

## 7. Where to expand (by value)
1. Month switcher on Home/Me/item pages (all hard-locked to current month). 2. Setup checklist + invite on Home. 3. Item detail as tabs (Overview · Expenses · Labels). 4. "What changed" line ("Car +₹2,400 vs Aug · 2 extra fills"). 5. Per-member page. 6. Desktop ⌘K search, `n` for new. 7. Expected/recurring + forecast. 8. Activity feed (low).

## 8. Top 10 (impact/effort)
1. Un-occlude submit; hide tabs on form routes (high/low). 2. Invite CTA → /signup?code=; /join/{code}; onboarding invite step (high/low-med). 3. Multi-select starter items; first item → add-expense (high/med). 4. Default item to most recent; date chips; collapse chips past 6 (high/low). 5. Round shares; rewrite ahead/behind + pro-rating copy (high/low). 6. Fix mobile matrix (med/low). 7. Ledger switch preserves amount (med/low). 8. Setup checklist on Home (med/low). 9. Month switcher (high/med). 10. Unify labels/naming; tooltips; reorder tabs (med/low).
