import {
  sanitizeAmountInput,
  resolveAmountOnBlur,
  evaluateAmountInput,
  type FormulaResult,
  type AmountBlurResult,
} from "./formula";
import { parseManualAmount } from "../../clasp/src/lib/domain/amountExpression";

/**
 * A named amount-input policy: sanitize (oninput), resolve (onblur), and
 * validate (save eligibility and payload value) always agree on whether a non-positive
 * result is acceptable, because they share one `allowNegative` choice made
 * exactly once, here.
 *
 * This exists because that choice used to be a boolean threaded separately
 * through every call site (PR #134, then ADR-0012): the blur handler and the validity
 * check could — and did — desync, since the sheet defaults to a direction
 * whose call site nobody had updated. Two call sites now import a named
 * adapter instead of deciding the flag themselves.
 */
export interface AmountField {
  sanitize(raw: string): string;
  resolve(raw: string): AmountBlurResult;
  /** Numeric value for submission, including blur's expression rounding. */
  validate(raw: string): FormulaResult;
}

function amountField(allowNegative: boolean): AmountField {
  return {
    sanitize: sanitizeAmountInput,
    resolve: (raw: string) => resolveAmountOnBlur(raw, allowNegative),
    validate: (raw: string) => {
      const resolved = resolveAmountOnBlur(raw, allowNegative);
      if (resolved.error) return { error: resolved.error };
      return evaluateAmountInput(resolved.amount ?? raw, allowNegative);
    },
  };
}

/** Manual entry amounts (Add/Edit Entry, either direction) — any sign, including zero. See ADR-0005. */
export const entryAmount = {
  sanitize: (raw: string) => raw,
  validate: parseManualAmount,
  resolve(raw: string): AmountBlurResult & { preview?: number } {
    if (!raw.trim()) return { amount: null, error: null };
    const result = parseManualAmount(raw);
    if ("error" in result) return { amount: null, error: result.error };
    return result.expression
      ? { amount: null, error: null, preview: result.value }
      : { amount: null, error: null };
  },
};

/** Fund Redistribution "Amount to move" — must be strictly positive. See ADR-0005. */
export const redistributionAmount: AmountField = amountField(false);
