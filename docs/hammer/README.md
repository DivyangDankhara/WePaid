# The December 2026 "hammer" review

A large parallel review of WePaid, run 7–9 December 2026 against a production build of this branch with a seeded demo household, plus the Expo app rendered with react-native-web.

- **[ui-findings.md](ui-findings.md)** lists every distinct UI problem (web and mobile app).
- **[code-findings.md](code-findings.md)** lists every distinct code, architecture, API, data and ops problem.
- **[findings/](findings/)** holds the full write-ups: one file per agent, one section per problem, each with severity, where, steps to reproduce, expected vs actual (with measured values), evidence, why it matters, a suggested fix, and whether earlier research (docs/product-review.md, docs/reviews/, docs/stress-test-2026-09-23.md) had flagged it.

Each problem is also a GitHub issue labelled `hammer-review`, plus `ui` or `code` and a `severity: …` label. The issue number is in the first column of the two lists.

## Security findings

The repository is public. Twelve findings are exploitable security issues in the deployed app, so their write-ups are **not** in this repository or in public issues. They are replaced here by a stub ("Security issue, reported privately"). The owner has the details in a private report, to be filed as private GitHub security advisories.

## How it was run

Every agent followed the same briefing:

- Report only verified problems: reproduced in the running app, measured (contrast, sizes, timings, HTTP responses), or plainly visible in code.
- Check product decisions in AGENTS.md before reporting something as a bug.
- Never change tracked code. Use your own test accounts for anything destructive.
- Write each problem up in a fixed format.

Tools were Playwright (Chromium), axe-core, simulated colour-vision deficiency, forced colours, zoom and text spacing, CPU and network throttling, property-based tests against independent reference implementations, and direct API calls.

| Track | Agents and focus |
|---|---|
| UI | U01 light-theme contrast · U02 dark-theme contrast · U03 data and member colours, charts · U04 shadows, elevation, radii · U05 typography · U06 spacing and layout · U07 buttons and links · U08 form inputs · U09 choice controls · U10 dialogs, sheets, menus, toasts · U11 keyboard · U12 screen-reader semantics · U18 Home · U20 add/edit expense · U29 navigation shell · BU1 household screens · BU2 personal and friends screens · BU3 landing, auth, onboarding, states, PWA, motion · BU4 responsive, dark, forced-colour, touch, icons, consistency, copy, money and date display · BU5 the mobile app |
| Code | C01 money parsing · C13 API authorization matrix · C44 review of the recent commits · BC1 domain maths · BC2 use cases and rules · BC3 API, transports and security · BC4 infrastructure and data · BC5 platform and code quality |

Duplicates were merged: when several agents found the same problem, it is one row and one issue, listing every report.

### Not covered

The last planned agent (BU6) stopped on a usage limit before writing anything, so these were not reviewed:

- data-heavy UI (thousands of expenses on screen);
- client-side performance under throttling;
- two users editing at once;
- a Nielsen heuristic pass;
- a table re-verifying every earlier research item.

Several agents did re-check the research items in their own areas; see "Prior research" in each write-up. BC4 measured server-side performance at 20k expenses.
