# WePaid mobile app: design brief

You are designing the Android and iOS app for **WePaid**. Design it modern, slick and native-feeling; it does **not** have to look like the WePaid website. The finished design is handed to Claude Code, which builds it in Expo (React Native). Everything under "Constraints" and "What to hand back" is what makes that handoff work, so please keep to it.

## The product in one minute

A household (a family, or flatmates; 2–6 people) shares things: the car, the bike, the kitchen, the geyser, the washing machine. Whoever pays for something records it: "₹1,500 · Car · Fuel · Priya paid". WePaid then answers two questions nobody can answer today:

1. **What does each thing really cost us?** (the car this month, this year)
2. **Who is ahead or behind?** Every expense is split fairly between the people it was for, so each person is "+₹2,310 ahead" or "−₹1,150 behind". There is no "settle up" in the household: it is about fairness at a glance, not debts.

Every expense belongs to an **item** (the car, the kitchen). Items have an emoji chosen by the household. Labels ("Fuel", "Groceries") are free text with suggestions.

## Who uses it, and when

- **Indian households first.** Rupees with Indian digit grouping (₹1,50,000), English UI.
- **Adding an expense happens standing at the petrol pump or the shop counter**, one-handed, right after paying, sometimes on a weak signal. It must take about five seconds: amount, item, done.
- **Checking happens at home, a few times a week:** this month's total, who is ahead, what the car cost.
- People who joined late or rarely open the app must understand Home in one look.

## Direction

- Modern and premium, but warm and calm: money in a family should not feel like a banking app or a spreadsheet.
- Big, confident numbers. Amounts are the hero of the product.
- Light **and** dark mode, both first-class.
- Keep: the name **WePaid**, the mark (a roof over a tick: a house, paid for) and a warm orange accent around `#e5602c`. You may evolve the orange, add a secondary colour, and choose fonts, shapes and illustration style freely.
- Motion should feel alive but quick: springy, never slow or decorative for its own sake.

## Screens to design (first release)

Design each at **390 × 844** (a modern iPhone), in light and dark. Name every artboard exactly as in the first column. Claude Code maps these names to files.

| Artboard | What it is | Content and actions | States to show |
|---|---|---|---|
| `welcome` | First screen when signed out: what WePaid is, in 2–3 swipeable slides | 1) Everything your home shares, in one place; 2) Whoever pays adds it in seconds; 3) Always know who’s ahead. Buttons: **Get started** (→ sign-up), **I already have an account** (→ sign-in) | each slide |
| `sign-in` | Email + password | Show/hide password, error message, link to sign-up, back | empty, error ("Invalid email or password") |
| `sign-up` | Name, email, password (min 8 chars) | Field errors, link to sign-in | empty, field errors |
| `onboarding-choose` | Signed in, no household yet | Greeting with first name; **Join your household** (have a code) / **Start a new household**; "Signed in as…", use another account | – |
| `onboarding-join` | Enter the 8-character invite code (e.g. `QFWK C4EU`) | Must accept a pasted code with spaces/dashes; join button | empty, typing, wrong code |
| `onboarding-create` | Name the household, pick currency | Currencies: INR, USD, EUR, GBP, AED, AUD, CAD, SGD, JPY. The phone’s time zone is used automatically | – |
| `onboarding-created` | Celebration: household ready | Show the invite code big, **Share invite** (opens the phone’s share sheet), **Go to Home** | – |
| `onboarding-joined` | Celebration: you joined "12B Rosewood" | **Go to Home** | – |
| `home` | Tab 1: the month at a glance | See "Home in detail" below | normal |
| `home-alone` | Home when you are the only member | Replace "who paid" with an invite card (code + share) | – |
| `home-empty` | New household, no items yet | Prompt to add the first item (the car, the kitchen…) | – |
| `expenses` | Tab 2: every expense, newest first | Grouped by day ("Today", "Yesterday", "27 Sept") with a day total. Row: item emoji, "Car · Fuel", "Priya paid", amount. Pull to refresh, loads more on scroll. Add button | normal, empty, loading more |
| `add-expense` | The five-second screen (a modal or sheet) | Amount with a numeric keypad and ₹ symbol; item picker (emoji + name, plus "New item"); **paid by** (members, "You" pre-selected); date (Today / Yesterday / pick a day); optional label with suggestions for the chosen item; optional note; Save | empty, filled, amount error |
| `edit-expense` | Same form, filled in | Save changes; **Delete** with a confirmation | normal, delete confirm |
| `new-item` | Add a shared thing | Name; kind: Vehicle / Appliance / Space / Other; emoji picker | – |
| `account` | Tab 3 | Your name and email; household name, currency, time zone; invite code + share; sign out | – |
| `offline` | Can’t reach WePaid | Explain, **Try again**, sign out. It is **not** the sign-in screen | – |
| `loading` | Skeleton for Home and the list | – | – |

The tab bar has three tabs: **Home, Expenses, Account**. A prominent add button (for example in the tab bar's centre, or floating) is welcome; adding an expense is the most frequent action.

### Home in detail

- Household name and month ("12B Rosewood · September 2026").
- **This month’s total**, big: ₹17,758. Below it: "−19% vs Aug (₹21,961)" or "Nothing recorded last month".
- **Add expense**, very easy to reach.
- **Who paid this month:** each member with their colour and initial, amount paid, and how far ahead or behind their fair share they are ("+₹2,310 ahead", "−₹2,651 behind", "even"). Your own row says "You".
- **Where it went:** this month’s top items with amount and share (a simple bar each).
- **Recent:** the last 5 expenses, and a way to see all.
- Optional, if you want it: a 12-month bar chart of monthly totals (the data exists).

## Real sample data (use it, it makes the design honest)

- **Household:** "12B Rosewood", INR, Asia/Kolkata. Invite code `QFWKC4EU`.
- **Members** (colour is theirs everywhere):
  - Alex (you, owner) `#2a78d6`;
  - Sam `#eb6834`;
  - Priya `#1baf7a`.

  More members take `#eda100`, `#e87ba4`, `#008300`, `#4a3aa7`, `#e34948` in that order.
- **Items:** 🚗 Car, 🏍️ Bike, 🍳 Kitchen, 🚿 Geyser, 🫧 Washing machine.
- **September:** total ₹17,758; August ₹21,961 (−19%); fair share about ₹5,919 each.
  - **People:**
    - You paid ₹6,261 (+₹342 ahead);
    - Priya paid ₹3,268 (−₹2,651 behind);
    - Sam paid ₹8,229 (+₹2,310 ahead).
  - **Top items:** Kitchen ₹8,534 · Car ₹7,129 · Bike ₹1,575 · Washing machine ₹520.
- **Recent expenses:**
  - Kitchen · Groceries, You paid, ₹1,731;
  - Bike · Fuel, Sam, ₹477;
  - Bike · Fuel, Priya, ₹530;
  - Car · Parking, Priya, ₹64;
  - Kitchen · Groceries, Sam, ₹942.
- **Label suggestions by kind:**
  - Vehicle: Fuel, Service, Repair, Insurance, Parking, Toll;
  - Appliance: Repair, Service, Parts, Consumables;
  - Space: Groceries, Gas, Utensils, Cleaning.
- **Money style:**
  - Headline figures in whole rupees (₹17,758). Rows keep paise when there are any (₹1,500.50).
  - Negative amounts use a real minus (−₹1,150).
  - Never show "ahead/behind" by colour alone: keep the sign or the word.

## What the app cannot do yet (don’t design these as if they exist)

If you have a great idea that needs one of these, include it, but label the artboard "needs backend".
- No receipt photos or attachments.
- No profile photos: members are an initial on their colour.
- No push notifications.
- No budgets, and no settling up between household members.
- No categories besides items and free-text labels.
- Personal spending, friends/groups and item details exist on the web but are not in this first mobile release.

## Constraints (so it can be built)

- **Phones only, portrait, 360–430 pt wide.** Respect the notch/Dynamic Island and the home indicator.
- **Touch targets at least 44 pt.** Text at least 12 pt, and the layout must survive larger system text.
- **Contrast of at least WCAG AA** in both modes.
- **Fonts:** the system font (SF Pro / Roboto) by default. A Google Font is fine: name it and its weights.
- **Icons:** items use emoji (users pick them). For interface icons, pick one set and name it. Lucide is easy to build; SF Symbols on iOS with Material Symbols on Android is the native option.
- **Native building blocks are cheap:** native tab bar, bottom sheets and modals, pull to refresh, swipe on list rows, the system share sheet, the system date picker, haptics.
- **Motion:** springs, fades, slides, scale, counting numbers, list-item entrances. Give each a duration or spring feel. Everything must respect "reduce motion".
- **No hover states.** Tap, long-press and swipe only.
- **Charts:** simple bars in one accent colour, with numbers readable without the chart.

## What to hand back

1. **Tokens:**
   - colours for light and dark, with names such as `background`, `surface`, `text`, `muted`, `accent`, `positive`, `negative`, `danger`, `border`;
   - a type scale (size, line height, weight);
   - spacing, corner radii, shadows or elevation;
   - motion (durations, easing or spring settings).
2. **Components**, each with its states:
   - buttons: primary, secondary, ghost, destructive, each pressed, disabled and loading;
   - text field: focus and error;
   - chip or segmented choice;
   - card, list row, avatar, amount display;
   - tab bar, sheet, confirmation dialog;
   - toast, empty state, skeleton.
3. **Every artboard in the table above,** light and dark, named exactly as listed.
4. **Motion notes** per interaction: what moves, from where, how long.
5. **A short list of anything that "needs backend".**
