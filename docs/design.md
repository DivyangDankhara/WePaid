# Visual design: "khata"

WePaid's look comes from the bahi-khata, the account book Indian households and shops keep: ruled
pages, a dyed cloth cover. The product is a household ledger, so the screens read like one.

## Tokens (src/ui/web/styles/globals.css)

| Role | Light | Dark | Notes |
|---|---|---|---|
| Page (`--background`) | `#faf5f9` | `#130b13` | faintly jamun-tinted; never cream |
| Cards (`--card`) | `#ffffff` | `#1d131d` | hairline ring, no drop shadow |
| Ink (`--foreground`) | `#21192a` | `#f7f2f6` | 15.8:1 / 17.4:1 on the page |
| Muted text | `#675b70` | `#b2a6b5` | ≥ 5.5:1 on every surface |
| Jamun, actions (`--primary`) | `#7b2564` | `#eaa4d2` | buttons, the +, selected chips and tiles |
| Jamun, data (`--brand`) | `#9b357f` | `#d98dc9` | bars, meters, the chart, the logo tile |
| Khata cover (`--cover`) | `#631c50` | `#521942` | the one bold surface (below) |
| Owed to you / you owe | `#00774b` / `#c51d28` | `#5aca94` / `#fc7a73` | money only; jamun stays far from both |

Every text pair is measured in the comments next to the token (WCAG 2.1). Member colours
(`MEMBER_COLORS`) are for people's avatars only, never for data.

## Type

Mukta (Ek Type, an Indian foundry) for everything: Latin and Devanagari, a native ₹, tabular
figures (`tnum`) for every amount. Weight carries hierarchy: 800 for the month total, 700 for page
titles, 600 for card titles and the current nav item, 400 for body. Labels are sentence case; no
all-caps eyebrows above headings.

## The khata cover

`KhataCover` (src/ui/web/components/app/khata-cover.tsx, the `.khata-cover` class): a jamun panel
ruled every 28px with the account book's double margin rule. It holds the month's total on Home and
Your spending, and is the landing page's hero. At most one per screen; everything around it stays
quiet (white cards, ink text). Focus turns white on it, and its own ink is `--cover-foreground` /
`--cover-muted`.

## Shape

Corners follow hierarchy: 20px for the cover, 14px for cards (`rounded-xl`), 10px for controls
(`rounded-lg`), pills for chips. Selected chips and tiles fill with jamun; unselected ones keep the
3:1 `--input` border.

The mobile app (apps/mobile/src/constants/theme.ts) carries the same palette in hex.
