import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, fireEvent, waitFor, within } from "@testing-library/svelte";
import type { Entry } from "../lib/types";
import { currentWeekKey } from "../lib/entriesFilter.svelte";
import EntriesView from "./EntriesView.svelte";

const mockStore = vi.hoisted(() => ({
  syncStatus: { phase: 'ready', detail: 'Up to date. Confirmed data from Sheets.', action: 'Refresh data' },
  retrySync: vi.fn(),
  loading: false,
  entries: [] as Entry[],
  categories: {} as Record<string, unknown>,
  config: { currency: "₱" },
  pendingIds: new Set<number>(),
  deletePendingIds: new Set<number>(),
  localIds: new Set<number>(),
  masterLoading: false,
  draining: false,
  drainQueue: vi.fn(),
  addEntry: vi.fn(),
  submitDeleteEntries: vi.fn(() => ({ accepted: true, completion: Promise.resolve(true) })),
  submitAddEntry: vi.fn(() => ({ accepted: true, completion: Promise.resolve(true) })),
  syncWaiting: false,
}));

vi.mock("../lib/store.svelte", () => ({ store: mockStore }));

function makeEntry(id: number, date: string, description = `Entry ${id}`): Entry {
  return { id, date, tag: "T", mainCategory: "FOOD", description, direction: "O", amount: 100 };
}

function baseProps(overrides: Record<string, unknown> = {}) {
  return {
    onadd: vi.fn(),
    onopenedit: vi.fn(),
    selectedWeek: currentWeekKey(),
    onweekchange: vi.fn(),
    scrollEl: null,
    scrollTop: 0,
    ...overrides,
  };
}

function getWeekTrigger(container: HTMLElement) {
  return container.querySelector("[data-week-trigger]") as HTMLElement;
}

it('labels each day group, including a single-entry day', () => {
  mockStore.entries = [makeEntry(1, '2026-05-24'), makeEntry(2, '2026-05-24'), makeEntry(3, '2026-05-25')];
  const view = render(EntriesView, baseProps({ selectedWeek: '2026-05-24' }));
  expect(view.getByRole('heading', { name: /May 24/ })).toBeInTheDocument();
  expect(view.getByRole('heading', { name: /May 25/ })).toBeInTheDocument();
  expect(view.getByRole('button', { name: /5\/25\/26.*Entry 3/ })).toBeInTheDocument();
});

it('keeps keyboard focus on the desktop selection action when entering and leaving selection', async () => {
  mockStore.entries = [makeEntry(1, '2026-05-24')];
  const view = render(EntriesView, baseProps({ selectedWeek: '2026-05-24' }));
  const select = view.getByRole('button', { name: 'Enter bulk-select mode' });
  select.focus();
  await fireEvent.click(select, { detail: 0 });
  const cancel = within(view.getByRole('banner')).getByRole('button', { name: 'Cancel' });
  await waitFor(() => expect(cancel).toHaveFocus());
  await fireEvent.click(cancel, { detail: 0 });
  await waitFor(() => expect(view.getByRole('button', { name: 'Enter bulk-select mode' })).toHaveFocus());
});

it('navigates displayed rows with arrows and prevents scrolling when toggling bulk selection', async () => {
  mockStore.entries = [makeEntry(1, '2026-05-24'), makeEntry(2, '2026-05-25')];
  const view = render(EntriesView, baseProps({ selectedWeek: '2026-05-24', selectMode: true }));
  const rows = view.getAllByRole('checkbox');
  await fireEvent.keyDown(window, { key: 'ArrowDown' });
  expect(rows[0]).toHaveFocus();
  await fireEvent.keyDown(rows[0], { key: 'ArrowDown' });
  expect(rows[1]).toHaveFocus();
  const space = new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true });
  rows[1].dispatchEvent(space);
  await waitFor(() => expect(rows[1]).toHaveAttribute('aria-checked', 'true'));
  expect(space.defaultPrevented).toBe(true);
  const heldSpace = new KeyboardEvent('keydown', { key: ' ', repeat: true, bubbles: true, cancelable: true });
  rows[1].dispatchEvent(heldSpace);
  expect(heldSpace.defaultPrevented).toBe(true);
  expect(rows[1]).toHaveAttribute('aria-checked', 'true');
});

it('bulk shortcuts select eligible entries once and open confirmation without deleting', async () => {
  mockStore.entries = [makeEntry(1, '2026-05-24'), makeEntry(2, '2026-05-25'), makeEntry(3, '2026-05-10')];
  mockStore.pendingIds = new Set([2]);
  mockStore.submitDeleteEntries.mockClear();
  const view = render(EntriesView, baseProps({ selectedWeek: '2026-05-24', selectMode: true }));
  await fireEvent.keyDown(window, { key: 'Delete' });
  expect(view.queryByRole('dialog')).not.toBeInTheDocument();
  await fireEvent.keyDown(window, { key: 'a', ctrlKey: true });
  await fireEvent.keyDown(window, { key: 'a', ctrlKey: true });
  expect(view.getAllByRole('checkbox')[0]).toHaveAttribute('aria-checked', 'true');
  expect(view.getAllByRole('checkbox')[1]).toHaveAttribute('aria-checked', 'false');
  await fireEvent.keyDown(window, { key: 'Delete' });
  expect(view.getByRole('dialog')).toHaveTextContent('Delete 1 entry?');
  expect(mockStore.submitDeleteEntries).not.toHaveBeenCalled();
  mockStore.pendingIds = new Set();
});

describe("EntriesView week selector", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-05-24")); // Sunday → week key "2026-05-24"
  });
  afterEach(() => vi.useRealTimers());

  it("trigger shows the route-selected week", () => {
    mockStore.entries = [];
    const { container } = render(EntriesView, baseProps());
    expect(getWeekTrigger(container)).toHaveTextContent(/may 24/i);
  });

  it("shows the route-selected current week when all entries are in past weeks", () => {
    mockStore.entries = [
      makeEntry(1, "2026-05-04"), // week of 2026-05-03
      makeEntry(2, "2026-05-11"), // week of 2026-05-10
    ];
    const { container } = render(EntriesView, baseProps());
    // Current week (May 24) should always be the default, even if it has no entries
    expect(getWeekTrigger(container)).toHaveTextContent(/may 24/i);
  });

  it("shows the route-selected current week when current week has entries", () => {
    mockStore.entries = [
      makeEntry(1, "2026-05-11"), // week of 2026-05-10
      makeEntry(2, "2026-05-24"), // current week
    ];
    const { container } = render(EntriesView, baseProps());
    expect(getWeekTrigger(container)).toHaveTextContent(/may 24/i);
  });

  it("opening the popover lists current week and entry week", async () => {
    mockStore.entries = [makeEntry(1, "2026-05-04")]; // week of 2026-05-03
    const { container } = render(EntriesView, baseProps());
    await fireEvent.click(getWeekTrigger(container));
    expect(document.body.querySelector("[data-week-key='2026-05-24']")).toBeInTheDocument();
    expect(document.body.querySelector("[data-week-key='2026-05-03']")).toBeInTheDocument();
  });

  it("always includes the current week even with no entries", async () => {
    mockStore.entries = [makeEntry(1, "2026-05-04")]; // week of 2026-05-03
    const { container } = render(EntriesView, baseProps());
    await fireEvent.click(getWeekTrigger(container));
    const keys = [...document.body.querySelectorAll("[data-week-row]")].map(r => r.getAttribute("data-week-key"));
    expect(keys).toContain("2026-05-24");
    expect(keys).toContain("2026-05-03");
  });

  it("no duplicate week rows when current week has entries", async () => {
    mockStore.entries = [makeEntry(1, "2026-05-24")];
    const { container } = render(EntriesView, baseProps());
    await fireEvent.click(getWeekTrigger(container));
    const matching = [...document.body.querySelectorAll("[data-week-key='2026-05-24']")];
    expect(matching).toHaveLength(1);
  });

  it("selecting a week from the popover delegates route navigation", async () => {
    mockStore.entries = [
      makeEntry(1, "2026-05-04"), // week of 2026-05-03
      makeEntry(2, "2026-05-11"), // week of 2026-05-10
    ];
    const onweekchange = vi.fn();
    const { container, queryByText } = render(EntriesView, baseProps({ onweekchange }));
    // default = current week → neither entry visible
    expect(queryByText("Entry 1")).not.toBeInTheDocument();
    await fireEvent.click(getWeekTrigger(container));
    const row = document.body.querySelector("[data-week-key='2026-05-03']") as HTMLElement;
    await fireEvent.click(row);
    expect(onweekchange).toHaveBeenCalledWith("2026-05-03");
  });

  it("keeps an empty route week selected when the direction filter excludes its entries", async () => {
    // Entry 1 is Outgoing in week May 3; Entry 2 is Incoming in current week
    mockStore.entries = [
      { ...makeEntry(1, "2026-05-04"), direction: "O" },
      { ...makeEntry(2, "2026-05-24"), direction: "I" },
    ];
    const { container, getByRole } = render(EntriesView, baseProps({ selectedWeek: "2026-05-03" }));

    // Now switch direction to "Incoming" — May 3 has no Incoming entries
    const incomingBtn = getByRole("radio", { name: /incoming/i });
    await fireEvent.click(incomingBtn);

    expect(getWeekTrigger(container)).toHaveTextContent(/may 3/i);
  });
});

describe("EntriesView add-entry card", () => {
  // Pin to week of May 17 so test entries (May 17 & May 20) are visible
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-05-17")); // Sunday → week key "2026-05-17"
  });
  afterEach(() => vi.useRealTimers());

  it("renders exactly one + ADD ENTRY button when entries exist", () => {
    mockStore.entries = [makeEntry(1, "2026-05-17"), makeEntry(2, "2026-05-20")];
    const { getAllByRole } = render(EntriesView, baseProps());
    const addButtons = getAllByRole("button", { name: /ADD ENTRY/ });
    expect(addButtons).toHaveLength(1);
    expect(addButtons[0].tagName).toBe("BUTTON");
    expect(addButtons[0].classList.contains("add-entry-card")).toBe(true);
  });

  it("keeps all real entry cards (append, not replace)", () => {
    mockStore.entries = [makeEntry(1, "2026-05-17", "Alpha"), makeEntry(2, "2026-05-20", "Beta")];
    const { container, getByText } = render(EntriesView, baseProps());
    const realCards = container.querySelectorAll(".entry-card:not(.add-entry-card)");
    expect(realCards).toHaveLength(2);
    expect(getByText("Beta")).toBeInTheDocument();
  });

  it("places the add card immediately after the last date-group", () => {
    mockStore.entries = [makeEntry(1, "2026-05-17"), makeEntry(2, "2026-05-20")];
    const { container, getByRole } = render(EntriesView, baseProps());
    const addCard = getByRole("button", { name: /ADD ENTRY/ });
    const allDateGroups = container.querySelectorAll(".date-group");
    const lastGroup = allDateGroups[allDateGroups.length - 1];
    // add card is a sibling after the last date-group (not inside it —
    // date-group has overflow:hidden which would clip the card's border-radius)
    expect(lastGroup.nextElementSibling).toBe(addCard);
  });

  it("calls onadd when + ADD ENTRY is clicked", async () => {
    mockStore.entries = [makeEntry(1, "2026-05-20")];
    const props = baseProps();
    const { getByRole } = render(EntriesView, props);
    await fireEvent.click(getByRole("button", { name: /ADD ENTRY/ }));
    expect(props.onadd).toHaveBeenCalledOnce();
  });

  it("shows a standalone add card and hides 'No entries found.' when empty", () => {
    mockStore.entries = [];
    const { getByRole, queryByText } = render(EntriesView, baseProps());
    expect(getByRole("button", { name: /ADD ENTRY/ })).toBeInTheDocument();
    expect(queryByText("No entries found.")).not.toBeInTheDocument();
  });

  it("calls onadd when the standalone empty-state add card is clicked", async () => {
    mockStore.entries = [];
    const props = baseProps();
    const { getByRole } = render(EntriesView, props);
    await fireEvent.click(getByRole("button", { name: /ADD ENTRY/ }));
    expect(props.onadd).toHaveBeenCalledOnce();
  });
});

describe("EntriesView skeleton loading", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-05-24"));
    mockStore.loading = true;
    mockStore.entries = [];
  });
  afterEach(() => {
    vi.useRealTimers();
    mockStore.loading = false;
  });

  it("when loading, does not render 'Loading' text", () => {
    const { queryByText } = render(EntriesView, baseProps());
    expect(queryByText(/loading/i)).not.toBeInTheDocument();
  });

  it("when loading, renders shimmer elements", () => {
    const { container } = render(EntriesView, baseProps());
    expect(container.querySelectorAll('[class*="shimmer"]').length).toBeGreaterThan(0);
  });

  it("when not loading, renders no shimmer elements", () => {
    mockStore.loading = false;
    const { container } = render(EntriesView, baseProps());
    expect(container.querySelectorAll('[class*="shimmer"]').length).toBe(0);
  });
});

describe("EntriesView local entry state (offline queue)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-05-17"));
    mockStore.loading = false;
    mockStore.pendingIds = new Set();
    mockStore.localIds = new Set();
    mockStore.drainQueue.mockReset();
  });
  afterEach(() => vi.useRealTimers());

  it("local entry renders a cloud indicator and shows the amount", () => {
    const entry = makeEntry(5, "2026-05-17", "Local entry");
    mockStore.entries = [entry];
    mockStore.localIds = new Set([5]);
    const { container, queryByRole } = render(EntriesView, baseProps());
    expect(container.querySelector("[data-local-indicator]")).toBeInTheDocument();
    expect(queryByRole("button", { name: /retry/i })).not.toBeInTheDocument();
    expect(queryByRole("button", { name: /dismiss/i })).not.toBeInTheDocument();
  });

  it("local entry card has a distinguishing border class (border-local)", () => {
    const entry = makeEntry(5, "2026-05-17", "Local entry");
    mockStore.entries = [entry];
    mockStore.localIds = new Set([5]);
    const { container } = render(EntriesView, baseProps());
    const card = container.querySelector(".entry-card:not(.add-entry-card)") as HTMLElement;
    expect(card.classList.contains("border-local")).toBe(true);
  });

  it("non-local entry is unaffected: no cloud indicator, opens edit on click", async () => {
    const entry = makeEntry(7, "2026-05-17", "Normal entry");
    mockStore.entries = [entry];
    mockStore.localIds = new Set();
    const props = baseProps();
    const { container, queryByTestId } = render(EntriesView, props);
    expect(container.querySelector("[data-local-indicator]")).not.toBeInTheDocument();
    const card = container.querySelector(".entry-card:not(.add-entry-card)") as HTMLElement;
    await fireEvent.click(card);
    expect(props.onopenedit).toHaveBeenCalledWith(entry);
  });
});

describe("EntriesView sync status recovery", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-05-17"));
    mockStore.loading = false;
    mockStore.pendingIds = new Set();
    mockStore.localIds = new Set();
    mockStore.draining = false;
    mockStore.syncWaiting = false;
    mockStore.syncStatus = { phase: 'ready', detail: 'Up to date.', action: 'Refresh data' };
    mockStore.retrySync.mockReset();
    mockStore.drainQueue.mockReset();
  });
  afterEach(() => vi.useRealTimers());

  it("Sync Now button is absent when localIds is empty", () => {
    mockStore.entries = [makeEntry(1, "2026-05-17")];
    mockStore.localIds = new Set();
    const { queryByRole } = render(EntriesView, baseProps());
    expect(queryByRole("button", { name: /sync now/i })).not.toBeInTheDocument();
  });

  it("Sync Now is available in status details for waiting local work", async () => {
    const entry = makeEntry(5, "2026-05-17", "Local");
    mockStore.entries = [entry];
    mockStore.localIds = new Set([5]);
    mockStore.syncWaiting = true;
    mockStore.syncStatus = { phase: 'waiting', detail: '1 pending change saved on this device.', action: 'Sync now' };
    const { getByRole } = render(EntriesView, baseProps());
    await fireEvent.click(getByRole("button", { name: /Sync status/ }));
    expect(getByRole("button", { name: /sync now/i })).toBeInTheDocument();
  });

  it("clicking Sync Now requests recovery", async () => {
    const entry = makeEntry(5, "2026-05-17", "Local");
    mockStore.entries = [entry];
    mockStore.localIds = new Set([5]);
    mockStore.syncWaiting = true;
    mockStore.syncStatus = { phase: 'waiting', detail: '1 pending change saved on this device.', action: 'Sync now' };
    const { getByRole } = render(EntriesView, baseProps());
    await fireEvent.click(getByRole("button", { name: /Sync status/ }));
    await fireEvent.click(getByRole("button", { name: /sync now/i }));
    expect(mockStore.retrySync).toHaveBeenCalledOnce();
  });
});

describe("EntriesView Redistribute action", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-05-17"));
    mockStore.loading = false;
    mockStore.entries = [];
    mockStore.localIds = new Set();
  });
  afterEach(() => vi.useRealTimers());

  it("renders a Redistribute action beside Select in the header", () => {
    const { getByRole } = render(EntriesView, baseProps());
    expect(getByRole("button", { name: /Redistribute/i })).toBeInTheDocument();
    expect(getByRole("button", { name: /Enter bulk-select mode/i })).toBeInTheDocument();
  });

  it("clicking Redistribute opens the RedistributeSheet", async () => {
    const { getByRole, findByText } = render(EntriesView, baseProps());
    await fireEvent.click(getByRole("button", { name: /Redistribute/i }));
    await waitFor(() => findByText("Redistribute Funds"));
  });
});
