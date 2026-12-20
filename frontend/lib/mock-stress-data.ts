import type { CategoryMap, Config, Entry } from "./types";

export const mockFixtures = [
  ["demo", "Demo data"],
  ["worst", "Worst case"],
  ["empty", "Empty"],
  ["one", "One"],
  ["large", "1,000 rows"],
] as const;

export type MockFixture = (typeof mockFixtures)[number][0];

export function readMockFixture(value: string | null): MockFixture {
  return mockFixtures.find(([key]) => key === value)?.[0] ?? "demo";
}

const longTag = "InternationalCourierAndCustomsClearance";
const receiptUrl = "https://example.com/workspaces/acme/projects/q3-launch/docs/9f8e7d6c5b4a?tab=comments&filter=unresolved";

export function mockStressData(
  fixture: Exclude<MockFixture, "demo">,
  daysAgo: (days: number) => string,
  categories: CategoryMap,
): { entries: Entry[]; config: Config; categories: CategoryMap } {
  const date = daysAgo(0);
  const row = (id: number, changes: Partial<Entry> = {}): Entry => ({
    id,
    date,
    direction: "O",
    tag: "Dining",
    mainCategory: "FOOD",
    description: "Lunch",
    amount: 1284,
    ...changes,
  });

  if (fixture === "empty") return { entries: [], config: { currency: "₱" }, categories };
  if (fixture === "one") {
    return { entries: [row(1, { description: "", amount: 1 })], config: { currency: "₱" }, categories };
  }
  if (fixture === "large") {
    return {
      entries: Array.from({ length: 1000 }, (_, i) => row(i + 1)),
      config: { currency: "₱" },
      categories,
    };
  }

  const entries = [
    row(1, { date: "1970-01-01", amount: 0, description: "Opening balance" }),
    row(2, { date: daysAgo(15), amount: 12_345_678.90, description: "Property purchase" }),
    row(3, { date: daysAgo(14), amount: -12_345_721.40, description: "Property reimbursement" }),
    row(4, { date: daysAgo(12), amount: 0.03, description: "Adjustment" }),
    row(12, { amount: -1234, tag: "Fuel", mainCategory: "TRANSIT", description: "Fuel reimbursement" }),
    row(5, { amount: 0, description: "" }),
    row(6, { amount: 0.1 + 0.2, description: "نور الهدى عبد الرحمن • 王秀英 • 👩🏽‍💻 • Đặng Thị Ngọc Hân" }),
    row(7, { amount: -42.5, description: "Refund: <b>receipt</b> &amp; **details**" }),
    row(8, {
      tag: longTag,
      mainCategory: "MISC",
      amount: 75.01,
      description: [receiptUrl, ...Array(12).fill("Courier receipt includes customs clearance and delivery to the regional office.")].join("\n"),
    }),
    row(9, { tag: "HOUSING", mainCategory: "HOUSING", direction: "I", amount: 123_456_789.09, description: "Property sale and escrow settlement" }),
    row(10, { tag: "FINANCE", mainCategory: "FINANCE", direction: "I", amount: -234_567_890.10, description: "^^ escrow adjustment" }),
    row(11, { date: daysAgo(-1), amount: 1, description: "Scheduled payment" }),
  ];
  return {
    entries,
    config: {
      currency: "PHP ",
      nickname: "Aleksandra-Wiśniewska-Kowalczyk-Montgomery-Súilleabháin",
    },
    categories: { ...categories, MISC: [...categories.MISC, longTag] },
  };
}
