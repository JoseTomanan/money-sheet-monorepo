export type ManualAmount = { value: number; expression?: string } | { error: string };

const literal = /^(?:\d+(?:\.\d*)?|\.\d+)/;
const plain = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/;
const invalid = { error: "Enter a finite number or arithmetic using +, -, *, /, parentheses, or SUM with numbers." };

export function roundSheetAmount(value: number): number {
  const rounded = Math.round(Math.abs(value));
  return value < 0 && rounded !== 0 ? -rounded : rounded;
}

export function parseManualAmount(raw: string): ManualAmount {
  const input = raw.trim();
  if (plain.test(input)) {
    const value = Number(input);
    return Number.isFinite(value) ? { value } : invalid;
  }
  if (input.length > 4096) return invalid;
  let rest = input.startsWith("=") ? input.slice(1) : input;

  function take(token: string): boolean {
    rest = rest.trimStart();
    if (!rest.toUpperCase().startsWith(token)) return false;
    rest = rest.slice(token.length);
    return true;
  }

  function number(): number {
    rest = rest.trimStart();
    const match = literal.exec(rest);
    if (!match) throw new Error();
    rest = rest.slice(match[0].length);
    return finite(Number(match[0]));
  }

  function finite(value: number): number {
    if (!Number.isFinite(value)) throw new Error();
    return value;
  }

  function factor(): number {
    if (take("+")) return factor();
    if (take("-")) return -factor();
    if (take("(")) {
      const value = sum();
      if (!take(")")) throw new Error();
      return value;
    }
    if (take("SUM")) {
      if (!take("(")) throw new Error();
      let total = 0;
      do {
        const sign = take("-") ? -1 : 1;
        if (sign === 1) take("+");
        total = finite(total + sign * number());
      } while (take(","));
      if (!take(")")) throw new Error();
      return total;
    }
    return number();
  }

  function product(): number {
    let value = factor();
    for (;;) {
      if (take("*")) value = finite(value * factor());
      else if (take("/")) value = finite(value / factor());
      else return value;
    }
  }

  function sum(): number {
    let value = product();
    for (;;) {
      if (take("+")) value = finite(value + product());
      else if (take("-")) value = finite(value - product());
      else return value;
    }
  }

  try {
    const value = sum();
    return rest.trim() ? invalid : { value: roundSheetAmount(value), expression: input };
  } catch {
    return invalid;
  }
}

export function amountExpressionFormula(expression: string): string {
  const explicit = expression.startsWith("=");
  const body = explicit ? expression.slice(1) : expression;
  return `=ROUND((${body}),0)${explicit ? '+N("=")' : ""}`;
}

export function readAmountExpression(formula: string): string | undefined {
  const match = /^=ROUND\(\(([\s\S]*)\),0\)(\+N\("="\))?$/i.exec(formula);
  if (!match) return undefined;
  const result = parseManualAmount((match[2] ? "=" : "") + match[1]);
  return "value" in result ? result.expression : undefined;
}
