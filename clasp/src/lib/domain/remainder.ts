import { roundSheetAmount } from "./amountExpression";

export interface RemainderIntent {
  total: number;
  linkedIds?: number[];
}

export interface EntryRemainder extends RemainderIntent {
  originalIds: number[];
  linkedIds: number[];
}

export function parseRemainderIntent(value: unknown): RemainderIntent | null {
  if (typeof value !== "object" || value === null) return null;
  const { total, linkedIds } = value as Partial<RemainderIntent>;
  if (typeof total !== "number" || !Number.isFinite(total)) return null;
  if (linkedIds === undefined) return { total };
  if (!Array.isArray(linkedIds) || !linkedIds.every((id) => Number.isSafeInteger(id) && id > 0)
    || new Set(linkedIds).size !== linkedIds.length) return null;
  return { total, linkedIds };
}

export function remainderAmount(total: number, amounts: Iterable<number>): number {
  let sum = 0;
  for (const amount of amounts) sum += amount;
  return roundSheetAmount(total - sum);
}

export function remainderFormula({ total, originalIds, linkedIds }: EntryRemainder): string {
  // Looking up the row by ID and then reading only that G cell avoids a circular
  // dependency on the remainder's own cell via a whole-column G range.
  const amounts = linkedIds.map((id) =>
    `LET(legRow,IFNA(MATCH(${id},$H:$H,0),0),IF(legRow=0,0,INDIRECT("G"&legRow)))`);
  const sum = amounts.length ? `SUM(${amounts.join(",")})` : "0";
  return `=ROUND(${total}-${sum},0)+N("ms-remainder:${total}:${originalIds.join(",")}:${linkedIds.join(",")}")`;
}

export function readRemainder(formula: string): EntryRemainder | undefined {
  const match = /\+N\("ms-remainder:([\d.eE+-]+):([\d,]+):([\d,]*)"\)$/i.exec(formula);
  if (!match) return undefined;
  const ids = (raw: string) => raw ? raw.split(",").map(Number) : [];
  const remainder = { total: Number(match[1]), originalIds: ids(match[2]), linkedIds: ids(match[3]) };
  if (!parseRemainderIntent(remainder) || !parseRemainderIntent({ total: remainder.total, linkedIds: remainder.originalIds })
    || !remainder.linkedIds.every((id) => remainder.originalIds.includes(id))) return undefined;
  return remainder;
}
