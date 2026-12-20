import { describe, it, expect } from "vitest";
import { entryAmount, redistributionAmount } from "./amountField";

describe("entryAmount / redistributionAmount — validate", () => {
  it("entryAmount accepts zero; redistributionAmount rejects it", () => {
    expect(entryAmount.validate("0")).toEqual({ value: 0 });
    expect(redistributionAmount.validate("0")).toEqual({ error: "Amount must be positive" });
  });

  it.each([
    ["-12.75", { value: -12.75 }],
    ["2+3*4", { value: 14, expression: "2+3*4" }],
    ["=SUM(2,-.5)", { value: 2, expression: "=SUM(2,-.5)" }],
    ["+(1.5)", { value: 2, expression: "+(1.5)" }],
  ])("validates %s using the manual amount grammar", (raw, expected) => {
    expect(entryAmount.validate(raw)).toEqual(expected);
  });

  it.each(["=1/0", "A1+10", "=SUM(A1:A2)", "=SUM(1+2,3)", "8/(2-2)", "=1 2", "=1e309", "1**2"])(
    "rejects unsupported or non-finite input %s before Save", (raw) => {
      expect(entryAmount.validate(raw)).toHaveProperty("error");
      expect(entryAmount.resolve(raw)).toMatchObject({ amount: null, error: expect.any(String) });
    },
  );
});

describe("entryAmount / redistributionAmount — resolve (onblur)", () => {
  it("keeps a manual expression editable and previews the Sheets-rounded result", () => {
    expect(entryAmount.resolve("=-(1+2)/2")).toEqual({ amount: null, error: null, preview: -2 });
    expect(entryAmount.validate("=-(1+2)/2")).toEqual({ value: -2, expression: "=-(1+2)/2" });
  });

  it("entryAmount resolves a negative amount cleanly; redistributionAmount errors on it", () => {
    expect(entryAmount.resolve("-50")).toEqual({ amount: null, error: null });
    expect(redistributionAmount.resolve("-50")).toEqual({ amount: null, error: "Amount must be positive" });
  });
});

describe("entryAmount / redistributionAmount — sanitize (oninput)", () => {
  it("keeps invalid manual text visible and retains the redistribution allowlist", () => {
    expect(entryAmount.sanitize("1a2b3.4")).toBe("1a2b3.4");
    expect(redistributionAmount.sanitize("1a2b3.4")).toBe("123.4");
  });
});
