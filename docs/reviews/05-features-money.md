# Feature ideation — money flows & budgeting

Code observations: expenses = item + paidBy + amount + date + label; no recurrence, payment method, transfers, attachments, amortization. memberTotals uses period-proportional presence — README claim "a joiner doesn't owe January's insurance" is only approximately true (a Feb joiner still gets 0.92/2.92 of the whole year's total incl. insurance). budgetStatus is generic → item budgets nearly free. No way to move an expense between ledgers. Year = Jan–Dec everywhere; Indian FY is Apr–Mar.

## Top 12 (ranked) — feature · vs no-splits · data · effort
1. "Whose turn" nudge — preselect/hint most-behind member in add form; Home shows "Sam's turn". REINFORCES. No schema. S.
2. Recurring, confirm-to-post — rent, EMI, society, maid, cylinder, broadband, insurance; appears as Due, one tap confirms; never auto-posts. `recurring_expenses(item_id, default_paid_by, amount, label, cadence, day_of_month, start/end, next_due, is_paused)` + `expenses.recurring_id`; mirror for personal. "Due" strip on Home + Me. M.
3. Move between ledgers — household→personal (pick category) / personal→household (pick item+payer); only the payer may move to their own personal ledger. Transactional actions; no schema. S.
4. Per-item monthly budget — `items.monthly_budget_minor`; BudgetMeter on item header + Home rows. S.
5. Amortize big-ticket expenses + per-expense presence — `expenses.spread_months`; stats weights each expense by who was present on its (spread) date → makes shares exactly as fair as claimed. REINFORCES. M.
6. Optional transfers record — `transfers(from, to, amount, date, note)`, `households.transfers_enabled` default false; delta = paid + out − in − fairShare; passive line on People card. Neutral if passive; undermines if it grows a debts graph. M.
7. Month-end summary card (1st–7th) + Share to WhatsApp via navigator.share; email later. S/M.
8. Income & savings line (personal) — `personal_incomes` or `personal_profiles.monthly_income_minor`; "Saved this month". M.
9. Payment method (UPI/cash/card/bank) — nullable enum on both expense tables; chips; filter. S.
10. Savings goals / sinking funds (personal) — `personal_goals` + contributions. M.
11. Tax tags + FY Apr–Mar — `personal_categories.tax_section`, `fiscal_year_start_month` (household + personal). M.
12. Receipt photos — `expense_attachments`; disk volume / blob. L.

## Build first
1. Recurring (confirm-to-post) — largest INR flows; without them totals/budgets are fiction. 2. Whose-turn nudge — operationalizes the thesis. 3. Move between ledgers — misfiling happens day one. Then per-item budgets.

## Reject
Split override per expense (even behind a toggle); multi-currency per expense; shared shopping list; household kitty/pooled fund. Defer: budget rollover, year-in-review.

## Should settle-up exist?
Yes, only as a PASSIVE RECORD, never a workflow: leaver with nonzero delta, or structural rent-payer receiving UPI transfers — otherwise ahead/behind is wrong forever. Minimal: transfers row, off by default, owner-enabled, second line under "Paid", folded into delta only. NOT: "you owe" plan, simplify debts, Settle-up button, mark-as-settled.

## India-specific gap regardless
fiscal_year_start_month setting (April) — small change to startOfYearISO callers, outsized credibility.
