# 0005 — Fund Redistribution modeled as negative-amount Incoming Entries

**Status**: Accepted

## Context

Moving budget from one Category to another (e.g., ₱1,000 from LIFESTYLE to FOOD) requires two writes to the spreadsheet. The candidate approaches were:

1. **Outgoing + Incoming pair**: one Outgoing entry tagged to a Subcategory under the source Category, one Incoming entry tagged to the target Category.
2. **Negative-amount Incoming pair**: one Incoming entry with a negative amount (tag = source Category), one Incoming entry with a positive amount (tag = target Category).

## Decision

Use approach 2: a pair of Incoming Entries where the drain leg carries a negative amount.

## Reasons

- Outgoing entries require a Subcategory tag. Modeling a redistribution as Outgoing would require adding a dedicated `Redistribution` Subcategory to every Category in the Categories sheet, polluting the Subcategory namespace with a structural concept.
- Incoming entries use Category tags directly. A negative-amount Incoming entry reduces `sum(Incoming where tag=Category)` by the transferred amount — the Budget formula absorbs it naturally with no schema changes.
- The two redistribution legs are structurally symmetric (both Incoming), making them easy to identify as a pair by description convention.

## Consequences

- `amount` on an Incoming Entry may be negative (or zero) — this is the redistribution drain leg.
- **Update (ADR-0012):** the manual entry form accepts any amount — positive, negative, or zero — on **either** direction, not only Incoming. Restricting Outgoing to positive-only amounts turned out to actively block legitimate use (e.g. logging a refund adjustment as a zero/negative Outgoing correction), and the direction-conditional rule was a frequent source of confusing, unexplained "Save" greyouts.
- **Update (ADR-0012):** the mechanism for this is now the named `entryAmount` adapter (`legacy/frontend/src/lib/amountField.ts`), not a direction-conditional `allowNegative` boolean threaded through call sites — that shape was why PR #134's fix silently failed to cover the Outgoing case. `splitEntry.ts`'s `validateLeg`/`validateSplit` call `entryAmount.validate`; `isSplitValid` no longer exists. See ADR-0012 for why.
- Positivity is still enforced, but only where it is actually meaningful: the dedicated Redistribute flow's "Amount to move" field uses the `redistributionAmount` adapter (also ADR-0012) — moving zero or a negative amount between Categories has no sensible meaning, so that field alone keeps the positive-only rule.
- `EntryRow` must not blindly prefix a `+` sign when `direction === 'I'` — it must check `amount >= 0` first.
- The MASTER sheet formulas are unaffected; `SUMIF` on the INCOMING/OUTGOING sheet correctly sums negative values.
