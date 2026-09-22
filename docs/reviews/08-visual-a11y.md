# Visual system & accessibility audit

## 1. Visual system
- Type scale coherent at top, noisy below 12px (9/10/11/12px ad hoc) → collapse to text-xs minimum.
- Card/ring usage consistent; radius uniform; dark mode holds.
- Brand orange does three jobs: brand, the only data hue, and by accident a MEMBER identity — MEMBER_COLORS[1] #eb6834 ≈ brand orange (Sam). "By label" brand bars sit beside "Who paid" Sam bars; Sam's avatar = Kitchen bar colour.
- Emoji-as-icons render differently per OS; 🫧 shows tofu on older Android/Win10; VS16 glyphs monochrome on some platforms.
- Dark-mode gap: current-month bar fillOpacity 0.45 reads pale in light but BROWN/DARKER in dark, inverting the cue.

## 2. Data visualisation
- 12-month chart: interval={1} never labels the current month; hover-only tooltip (nothing for touch/keyboard); bars not clickable (Dec ₹30K spike dead-ends); no month switcher. Fix: label last tick "Sep · so far", wrap bars in Link to /expenses?month=, tint fill (color-mix brand 40% card) or hatch, click tooltip on coarse pointers.
- Bar lists: bars scaled to max while hint says share of total (Kitchen 48% shows 100% bar).
- Budget meters: three warm hues (25°/45°/80°) collapse under protan/deutan; "on track" being orange is backwards; today marker 1px foreground/40 barely visible, invisible at size sm; aria-valuenow capped → SR never hears "over". Fix: under = neutral/positive, watch = amber + ⚠ icon, over = red + icon; marker w-0.5 foreground/70; uncapped aria-valuenow + aria-valuetext.
- Matrix: dark mode white text on 72% brand ≈2.5:1 (fails); no legend; column order (Priya, Sam, You) contradicts cards (You, Sam, Priya); "–" at muted/50 invisible.
- Stat tiles: "Last month" duplicates hero's "−19% vs Aug"; consider sparkline or "Avg month".

## 3. WCAG 2.2 AA risks
- --positive (≈3.3:1) / --negative (≈3.9:1) on white, used at 10px badges → darken to L≈0.50/0.48; badge text-xs.
- White on brand orange step numbers and white initials on #1baf7a/#eb6834 ≈2.6–3.1:1; inkOn threshold 0.6 too high → ~0.45.
- role="radio" chips: every chip a Tab stop, no arrow keys/roving tabindex, no focus-visible ring; aria-label "Item" ≠ visible label; emoji not aria-hidden ("frying pan Kitchen"). → Base UI RadioGroup or roving tabindex + arrows; aria-labelledby; focus ring; aria-hidden emoji.
- FieldError role=alert not linked via aria-describedby/aria-errormessage.
- Zero prefers-reduced-motion handling.
- Chart role=img exposes no values; table fallback is collapsed 12px muted.
- Segmented controls: People range Links lack aria-current; ledger switch uses tablist/tab roles on links with no arrow behaviour → aria-current, drop tab roles.
- Bottom tabs: targets OK; labels 11px → text-xs; nav unnamed → aria-label="Primary".
- muted/50 matrix dash fails.
- "−₹2,651 behind" reads "minus … behind" → aria-label without sign.

## 4. Responsive (390px)
- mobile-dash: full-width "All time" tile leaves ~60% empty → 3-up compact or stack.
- mobile-me: "Budgets" button lands beside "On track" badge from a different flex container → move into section header.
- mobile-people: "You" and "Total" columns off-screen with no scroll affordance → gradient fade + hint, or transpose under sm.
- mobile-new: submit occluded by fixed tab bar/FAB; FAB redundant on add route → hide BottomTabs on add routes or sticky submit row.
- Filters wrap into 3 rows → "Filters (2)" sheet on mobile.
- Header h-14 PLUS paddingTop safe-top → height should be calc(3.5rem + safe-top).

## 5. Micro-interactions
Toasts specific (good); no Undo on delete; one dashboard-shaped loading.tsx for every route → per-route skeletons; no optimistic UI; filter transition pending flag discarded → aria-busy + opacity; matrix/"Who paid" empty fall back to plain text not EmptyState; disabled Save at opacity-50 looks broken.

## 6. Where the UI can expand (ranked)
1. Clickable months + month switcher. 2. Calendar heatmap of daily spend on Me (dailySeries exists). 3. Print/PDF statement (item cost-of-ownership, monthly household). 4. Consistent category iconography (lucide tint) or Noto Color Emoji webfont. 5. Per-item colour palette (separate from members) + optional item photo. 6. Sparklines in stat tiles. 7. Landing: add cost-of-ownership visual; reduce CTA orange glow.

## 7. Top 10 (impact/effort)
1. Fix --positive/--negative lightness; badge text-xs. 2. Real radio semantics + focus ring + aria-labelledby + aria-hidden emoji. 3. Current-month bar tint not opacity; "Sep · so far"; clickable bars. 4. CVD-safe severity + visible today marker + uncapped aria. 5. Global reduced-motion rule. 6. Stop brand/Sam collision (neutral "Who paid" bars or reorder MEMBER_COLORS if validation holds). 7. Matrix dark ramp/ink, legend, column order, mobile fade. 8. Hide tabs/FAB or sticky submit on add routes. 9. Per-route loading.tsx, Undo on delete, pending on filters. 10. Emoji strategy + aria-hidden audit.
