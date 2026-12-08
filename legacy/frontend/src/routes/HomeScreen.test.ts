import { describe, it, expect, vi, beforeEach } from "vitest";
import { render } from "@testing-library/svelte";
import HomeScreen from "./HomeScreen.svelte";

const mockStore = vi.hoisted(() => ({
  syncStatus: { phase: 'ready', detail: 'Up to date. Confirmed data from Sheets.', action: 'Refresh data' },
  retrySync: vi.fn(),
  loading: true,
  entries: [],
  homeMaster: { onHand: 0, budgets: {} as Record<string, number> },
  homeBalancesEstimated: false,
  categories: {} as Record<string, string[]>,
  config: { currency: "₱" },
  masterLoading: false,
  error: null as string | null,
}));

vi.mock("../lib/store.svelte", () => ({ store: mockStore }));

const baseProps = { onnavigate: vi.fn() };

describe("HomeScreen hero card content", () => {
  it("renders a wide negative ON HAND balance in semibold tabular currency", () => {
    mockStore.loading = false;
    mockStore.homeMaster.onHand = -12345678;
    const { container } = render(HomeScreen, baseProps);
    const amount = container.querySelector('.hero-amount span') as HTMLElement;
    expect(amount).toHaveTextContent('-₱12,345,678.00');
    expect(amount.style.fontFamily).toBe('var(--font-mono)');
    expect(amount.style.fontVariantNumeric).toBe('tabular-nums');
    expect(amount.style.fontWeight).toBe('600');
    mockStore.homeMaster.onHand = 0;
  });
  it("when not loading, renders the ON HAND label", () => {
    mockStore.loading = false;
    const { getByText } = render(HomeScreen, baseProps);
    expect(getByText("On hand")).toBeInTheDocument();
  });

  it("when not loading, does not render 'This Month' sub-stat", () => {
    mockStore.loading = false;
    const { queryByText } = render(HomeScreen, baseProps);
    expect(queryByText("This Month")).not.toBeInTheDocument();
  });

  it("when not loading, does not render 'All Total' sub-stat", () => {
    mockStore.loading = false;
    const { queryByText } = render(HomeScreen, baseProps);
    expect(queryByText("All Total")).not.toBeInTheDocument();
  });
});

describe("HomeScreen skeleton loading", () => {
  beforeEach(() => {
    mockStore.loading = true;
  });

  it("when loading, does not render 'Loading' text", () => {
    const { queryByText } = render(HomeScreen, baseProps);
    expect(queryByText(/loading/i)).not.toBeInTheDocument();
  });

  it("when loading, renders shimmer elements", () => {
    const { container } = render(HomeScreen, baseProps);
    expect(container.querySelectorAll('[class*="shimmer"]').length).toBeGreaterThan(0);
  });

  it("when not loading, renders no shimmer elements", () => {
    mockStore.loading = false;
    const { container } = render(HomeScreen, baseProps);
    expect(container.querySelectorAll('[class*="shimmer"]').length).toBe(0);
  });
});
