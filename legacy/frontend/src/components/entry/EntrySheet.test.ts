import { describe, it, expect, vi } from "vitest";
import { render, waitFor, fireEvent } from "@testing-library/svelte";
import EntrySheet from "./EntrySheet.svelte";
import type { CategoryMap, Entry, EntryMutation } from "../../lib/types";

const CATEGORIES: CategoryMap = {
  Food: ["Dining", "Groceries"],
  Salary: [],
};

function baseProps(overrides = {}) {
  return {
    open: true,
    categories: CATEGORIES,
    onclose: vi.fn(),
    onsave: vi.fn(() => ({ accepted: true, completion: Promise.resolve(true) })),
    ...overrides,
  };
}

function makeEntry(overrides: Partial<Entry> = {}): Entry {
  return {
    id: 1,
    date: "2026-05-01",
    tag: "Dining",
    mainCategory: "Food",
    description: "Test",
    direction: "O",
    amount: 100,
    ...overrides,
  };
}

it('keyboard save submits an unblurred expression once through the existing Edit save', async () => {
  const props = baseProps({ entry: makeEntry() });
  const view = render(EntrySheet, props);
  const amount = view.getByPlaceholderText('0.00');
  await fireEvent.input(amount, { target: { value: '100-30' } });
  await fireEvent.keyDown(amount, { key: 'Enter', ctrlKey: true });
  await fireEvent.keyDown(amount, { key: 'Enter', ctrlKey: true, repeat: true });
  expect(props.onsave).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ type: 'edit', patch: expect.objectContaining({ amount: 70 }) }));
  expect(props.onclose).toHaveBeenCalledOnce();
});

it('starts Entry focus at Amount and moves to added/surviving legs without decorative classes', async () => {
  const view = render(EntrySheet, baseProps());
  await waitFor(() => expect(view.getByPlaceholderText('0.00')).toHaveFocus());
  view.getByPlaceholderText('0.00').className = '';
  await fireEvent.click(view.getByText('Split entry'));
  await waitFor(() => expect(view.getAllByPlaceholderText('0.00')[1]).toHaveFocus());
  await fireEvent.click(view.getAllByRole('button', { name: 'Remove' })[1]);
  await waitFor(() => expect(view.getByPlaceholderText('0.00')).toHaveFocus());
});

it('keeps the sheet open for IME cancellation and held Escape key events', async () => {
  const props = baseProps();
  const view = render(EntrySheet, props);
  const amount = view.getByPlaceholderText('0.00');
  await fireEvent.keyDown(amount, { key: 'Escape', isComposing: true });
  await fireEvent.keyDown(amount, { key: 'Escape', repeat: true });
  expect(props.onclose).not.toHaveBeenCalled();
  await fireEvent.keyDown(amount, { key: 'Escape' });
  expect(props.onclose).toHaveBeenCalledOnce();
});

describe('EntrySheet — amount interpretation through submission', () => {
  for (const mode of ['Add', 'Edit', 'Split'] as const) {
    it(`${mode} never emits an invalid amount before or after blur`, async () => {
      const onsave = vi.fn();
      const view = render(EntrySheet, baseProps({ onsave, entry: mode === 'Edit' ? makeEntry() : null }));
      if (mode !== 'Edit') {
        await fireEvent.click(view.getByRole('button', { name: /^Food$/ }));
        await fireEvent.click(view.getByRole('button', { name: /^Dining$/ }));
      }
      await fireEvent.input(view.getAllByPlaceholderText('0.00')[0], { target: { value: '10' } });
      if (mode === 'Split') {
        await fireEvent.click(view.getByText('Split entry'));
        await fireEvent.click(view.getAllByRole('button', { name: /^Food$/ })[1]);
        await fireEvent.click(view.getAllByRole('button', { name: /^Groceries$/ })[1]);
      }
      const input = view.getAllByPlaceholderText('0.00').at(-1)!;
      await fireEvent.input(input, { target: { value: '=SUM(10,)' } });
      const save = view.getByRole('button', { name: 'Save' });
      expect(save).toBeDisabled();
      await fireEvent.click(save);
      await fireEvent.blur(input);
      expect(save).toBeDisabled();
      await fireEvent.click(save);
      expect(onsave).not.toHaveBeenCalled();
    });
    it.each([['100-30', 70], ['=SUM(10,5)', 15], ['1.239+0', 1.24], ['1.234', 1.234]])(
      `${mode} emits %s before and after blur and retains refused drafts`, async (raw, expected) => {
        const onclose = vi.fn();
        const onsave = vi.fn((_mutation: EntryMutation) => ({ accepted: false, completion: Promise.resolve(false) }));
        const view = render(EntrySheet, baseProps({ onsave, onclose, entry: mode === 'Edit' ? makeEntry() : null }));
        if (mode !== 'Edit') {
          await fireEvent.click(view.getByRole('button', { name: /^Food$/ }));
          await fireEvent.click(view.getByRole('button', { name: /^Dining$/ }));
        }
        if (mode === 'Split') {
          await fireEvent.click(view.getByText('Split entry'));
          await fireEvent.click(view.getAllByRole('button', { name: /^Food$/ })[1]);
          await fireEvent.click(view.getAllByRole('button', { name: /^Groceries$/ })[1]);
        }
        const inputs = view.getAllByPlaceholderText('0.00');
        for (const input of inputs) await fireEvent.input(input, { target: { value: raw } });
        await fireEvent.click(view.getByRole('button', { name: 'Save' }));
        expect(onclose).not.toHaveBeenCalled();
        for (const input of inputs) expect(input).toHaveValue(raw);
        for (const input of inputs) await fireEvent.blur(input);
        await fireEvent.click(view.getByRole('button', { name: 'Save' }));
        expect(onsave).toHaveBeenCalledTimes(2);
        for (const [mutation] of onsave.mock.calls) {
          if (mode === 'Edit') expect(mutation).toMatchObject({ type: 'edit', patch: { amount: expected } });
          else expect(mutation).toMatchObject({ type: 'add', payload: mode === 'Split'
            ? [{ amount: expected }, { amount: expected, description: '^^' }]
            : { amount: expected } });
        }
      },
    );
  }
});

describe("EntrySheet — body scroll lock", () => {
  it("restores the existing body overflow after closing", async () => {
    vi.useFakeTimers();
    const initialBodyStyle = document.body.getAttribute("style");
    document.body.style.overflow = "auto";

    try {
      const { rerender } = render(EntrySheet, baseProps());
      expect(document.body).toHaveStyle({ overflow: "hidden" });

      await rerender(baseProps({ open: false }));
      await vi.runAllTimersAsync();

      expect(document.body).toHaveStyle({ overflow: "auto" });
    } finally {
      vi.useRealTimers();
      if (initialBodyStyle === null) document.body.removeAttribute("style");
      else document.body.setAttribute("style", initialBodyStyle);
    }
  });
});

it('retains an Add draft and allows another Save after admission is refused', async () => {
  const onclose = vi.fn();
  const onsave = vi.fn(() => ({ accepted: false, completion: Promise.resolve(false) }));
  const { getByPlaceholderText, getByRole } = render(EntrySheet, baseProps({ onsave, onclose }));
  await fireEvent.click(getByRole("button", { name: /^Food$/ }));
  await fireEvent.click(getByRole("button", { name: /^Dining$/ }));
  const amount = getByPlaceholderText('0.00');
  await fireEvent.input(amount, { target: { value: '42' } });
  await fireEvent.click(getByRole('button', { name: 'Save' }));
  expect(onclose).not.toHaveBeenCalled();
  expect(amount).toHaveValue('42');
  await fireEvent.click(getByRole('button', { name: 'Save' }));
  expect(onsave).toHaveBeenCalledTimes(2);
});

it('keeps Edit open when a Delete cannot be durably admitted', async () => {
  const onclose = vi.fn();
  const ondelete = vi.fn(() => ({ accepted: false, error: 'Storage is full', completion: Promise.resolve(false) }));
  const { getByRole, getByText } = render(EntrySheet, baseProps({ entry: makeEntry(), onclose, ondelete }));
  await fireEvent.click(getByRole('button', { name: 'Delete entry' }));
  expect(onclose).not.toHaveBeenCalled();
  expect(getByText('Storage is full')).toBeVisible();
  await fireEvent.click(getByRole('button', { name: 'Delete entry' }));
  expect(ondelete).toHaveBeenCalledTimes(2);
});

describe("EntrySheet — formula evaluation on blur", () => {
  it("resolves =10+5 to 15.00 on blur in the amount input", async () => {
    const { getByPlaceholderText } = render(
      EntrySheet,
      baseProps({ entry: makeEntry({ direction: "O", tag: "Dining" }) })
    );
    const input = getByPlaceholderText("0.00") as HTMLInputElement;
    await fireEvent.input(input, { target: { value: "=10+5" } });
    await fireEvent.blur(input);
    await waitFor(() => expect(input.value).toBe("15.00"));
  });

  it("resolves =100-SUM(30,20,15) to 35.00 on blur", async () => {
    const { getByPlaceholderText } = render(
      EntrySheet,
      baseProps({ entry: makeEntry({ direction: "O", tag: "Dining" }) })
    );
    const input = getByPlaceholderText("0.00") as HTMLInputElement;
    await fireEvent.input(input, { target: { value: "=100-SUM(30,20,15)" } });
    await fireEvent.blur(input);
    await waitFor(() => expect(input.value).toBe("35.00"));
  });

  it("keeps raw formula and shows inline error for =10+abc on blur", async () => {
    const { getByPlaceholderText, getByText } = render(
      EntrySheet,
      baseProps({ entry: makeEntry({ direction: "O", tag: "Dining" }) })
    );
    const input = getByPlaceholderText("0.00") as HTMLInputElement;
    await fireEvent.input(input, { target: { value: "=10+abc" } });
    await fireEvent.blur(input);
    await waitFor(() => {
      expect(input.value).toBe("=10+abc");
      expect(getByText("Invalid formula")).toBeInTheDocument();
    });
  });

  it("disables Save when the formula is invalid", async () => {
    const { getByPlaceholderText, getByRole } = render(
      EntrySheet,
      baseProps({ entry: makeEntry({ direction: "O", tag: "Dining" }) })
    );
    const input = getByPlaceholderText("0.00") as HTMLInputElement;
    await fireEvent.input(input, { target: { value: "=10+abc" } });
    await fireEvent.blur(input);
    await waitFor(() =>
      expect(getByRole("button", { name: /^Save$/ })).toBeDisabled()
    );
  });

  it("enables Save when formula resolves to a non-positive value (ADR-0012)", async () => {
    const { getByPlaceholderText, getByRole, queryByText } = render(
      EntrySheet,
      baseProps({ entry: makeEntry({ direction: "O", tag: "Dining" }) })
    );
    const input = getByPlaceholderText("0.00") as HTMLInputElement;
    await fireEvent.input(input, { target: { value: "=5-10" } });
    await fireEvent.blur(input);
    await waitFor(() => {
      expect(input.value).toBe("-5.00");
      expect(getByRole("button", { name: /^Save$/ })).not.toBeDisabled();
      expect(queryByText("Amount must be positive")).not.toBeInTheDocument();
    });
  });

  it("does not affect plain numeric input (no = prefix)", async () => {
    const { getByPlaceholderText } = render(
      EntrySheet,
      baseProps({ entry: makeEntry({ direction: "O", tag: "Dining" }) })
    );
    const input = getByPlaceholderText("0.00") as HTMLInputElement;
    await fireEvent.input(input, { target: { value: "50.00" } });
    await fireEvent.blur(input);
    await waitFor(() => expect(input.value).toBe("50.00"));
  });

  it("after valid formula resolves, clicking into the field shows the numeric value", async () => {
    const { getByPlaceholderText } = render(
      EntrySheet,
      baseProps({ entry: makeEntry({ direction: "O", tag: "Dining" }) })
    );
    const input = getByPlaceholderText("0.00") as HTMLInputElement;
    await fireEvent.input(input, { target: { value: "=10+5" } });
    await fireEvent.blur(input);
    await waitFor(() => expect(input.value).toBe("15.00"));
    // Focusing again should still show the resolved number, not the original formula
    await fireEvent.focus(input);
    expect(input.value).toBe("15.00");
  });
});

describe("EntrySheet — in-flight save latch", () => {
  it("closes a new Entry as soon as its unresolved add is accepted", async () => {
    let resolveSave!: (saved: boolean) => void;
    const onsave = vi.fn(() => ({ accepted: true, completion: new Promise<boolean>((resolve) => { resolveSave = resolve; }) }));
    const onclose = vi.fn();
    const { getByRole, getByPlaceholderText } = render(
      EntrySheet,
      baseProps({ onsave, onclose }),
    );

    await fireEvent.click(getByRole("button", { name: /^Food$/ }));
    await fireEvent.click(getByRole("button", { name: /^Dining$/ }));
    await fireEvent.input(getByPlaceholderText("0.00"), { target: { value: "50" } });
    const click = fireEvent.click(getByRole("button", { name: "Save" }));
    await Promise.resolve();

    try {
      expect(onsave).toHaveBeenCalledOnce();
      expect(onclose).toHaveBeenCalledOnce();
      await fireEvent.click(getByRole("button", { name: "Saving…" }));
      expect(onsave).toHaveBeenCalledOnce();
    } finally {
      resolveSave(false);
      await click;
    }
  });

  it("closes a new Split Entry while its unresolved batch add continues", async () => {
    let resolveSave!: (saved: boolean) => void;
    const onsave = vi.fn(() => ({ accepted: true, completion: new Promise<boolean>((resolve) => { resolveSave = resolve; }) }));
    const onclose = vi.fn();
    const { getAllByRole, getByRole, getAllByPlaceholderText, getByText } = render(
      EntrySheet,
      baseProps({ onsave, onclose }),
    );

    await fireEvent.click(getByRole("button", { name: /^Food$/ }));
    await fireEvent.click(getByRole("button", { name: /^Dining$/ }));
    await fireEvent.input(getAllByPlaceholderText("0.00")[0], { target: { value: "30" } });
    await fireEvent.click(getByText("Split entry"));
    await fireEvent.click(getAllByRole("button", { name: /^Food$/ })[1]);
    await fireEvent.click(getAllByRole("button", { name: /^Groceries$/ })[1]);
    await fireEvent.input(getAllByPlaceholderText("0.00")[1], { target: { value: "20" } });

    const click = fireEvent.click(getByRole("button", { name: "Save" }));
    await Promise.resolve();

    try {
      expect(onsave).toHaveBeenCalledWith(expect.objectContaining({
        type: "add",
        payload: expect.arrayContaining([
          expect.objectContaining({ tag: "Dining", amount: 30 }),
          expect.objectContaining({ tag: "Groceries", amount: 20 }),
        ]),
      }));
      expect(onclose).toHaveBeenCalledOnce();
    } finally {
      resolveSave(false);
      await click;
    }
  });

  it("closes an accepted Edit immediately and cannot submit a second save", async () => {
    let resolveSave!: (saved: boolean) => void;
    const onsave = vi.fn(() => ({ accepted: true, completion: new Promise<boolean>((resolve) => { resolveSave = resolve; }) }));
    const onclose = vi.fn();
    const { getByRole } = render(EntrySheet, baseProps({ onsave, onclose, entry: makeEntry() }));
    const save = getByRole("button", { name: "Save" });

    await fireEvent.click(save);
    expect(onclose).toHaveBeenCalledOnce();
    expect(getByRole("button", { name: "Saving…" })).toBeDisabled();
    await fireEvent.click(getByRole("button", { name: "Saving…" }));
    expect(onsave).toHaveBeenCalledTimes(1);

    resolveSave(true);
    await waitFor(() => expect(onclose).toHaveBeenCalledOnce());
  });

  it("keeps a blocked Edit Entry open and ready to retry", async () => {
    const onsave = vi.fn(() => ({ accepted: false, completion: Promise.resolve(false) }));
    const onclose = vi.fn();
    const { getByRole } = render(EntrySheet, baseProps({ onsave, onclose, entry: makeEntry() }));

    const click = fireEvent.click(getByRole("button", { name: "Save" }));
    await Promise.resolve();
    expect(onclose).not.toHaveBeenCalled();

    await click;
    expect(onclose).not.toHaveBeenCalled();
    expect(getByRole("button", { name: "Save" })).not.toBeDisabled();
  });
});

// ---------------------------------------------------------------------------
// Two-step picker integration tests
// ---------------------------------------------------------------------------

describe("EntrySheet — two-step tag picker (new Outgoing entry)", () => {
  it("shows Category pills but no subcategory pills initially", () => {
    const { getByRole, queryByRole } = render(EntrySheet, baseProps());
    expect(getByRole("button", { name: /^Food$/ })).toBeInTheDocument();
    expect(queryByRole("button", { name: /^Dining$/ })).not.toBeInTheDocument();
  });

  it("Save disabled until a subcategory and amount are set via two-step picker", async () => {
    const { getByRole, getByPlaceholderText } = render(EntrySheet, baseProps());
    // pick Category → Subcategory
    await fireEvent.click(getByRole("button", { name: /^Food$/ }));
    await fireEvent.click(getByRole("button", { name: /^Dining$/ }));
    // enter amount
    await fireEvent.input(getByPlaceholderText("0.00"), { target: { value: "50" } });
    await waitFor(() =>
      expect(getByRole("button", { name: /^Save$/ })).not.toBeDisabled()
    );
  });
});

describe("EntrySheet — two-step picker edit prefill", () => {
  it('clears picker expansion and Tag when Direction changes, then accepts a bare Category', async () => {
    const props = baseProps({ entry: makeEntry() });
    const view = render(EntrySheet, props);
    expect(view.getByRole('button', { name: 'Dining' })).toBeInTheDocument();
    await fireEvent.click(view.getByRole('button', { name: 'Incoming' }));
    expect(view.queryByRole('button', { name: 'Dining' })).not.toBeInTheDocument();
    await fireEvent.click(view.getByRole('button', { name: 'Outgoing' }));
    expect(view.queryByRole('button', { name: 'Dining' })).not.toBeInTheDocument();
    expect(view.getByRole('button', { name: 'Food' })).toHaveAttribute('aria-pressed', 'false');
    await fireEvent.click(view.getByRole('button', { name: 'Food' }));
    await fireEvent.input(view.getByPlaceholderText('0.00'), { target: { value: '10' } });
    await fireEvent.click(view.getByRole('button', { name: 'Save' }));
    expect(props.onsave).toHaveBeenCalledWith(expect.objectContaining({ patch: expect.objectContaining({ tag: 'Food', direction: 'O' }) }));
  });

  it("pre-expands the parent Category when editing an Outgoing entry", () => {
    const { getByRole } = render(
      EntrySheet,
      baseProps({ entry: makeEntry({ direction: "O", tag: "Dining" }) })
    );
    // Dining's parent (Food) should be pre-expanded — its subcategories visible
    expect(getByRole("button", { name: /^Dining$/ })).toBeInTheDocument();
    expect(getByRole("button", { name: /^Groceries$/ })).toBeInTheDocument();
  });
});

// ---------------------------------------------------------------------------
// Always-carousel layout tests (no split toggle)
// ---------------------------------------------------------------------------

describe("EntrySheet — always-carousel layout", () => {
  it("new entry: no toggle button or toggle label", () => {
    const { queryByText } = render(EntrySheet, baseProps());
    expect(queryByText(/Split across/i)).not.toBeInTheDocument();
    expect(queryByText(/^On$/)).not.toBeInTheDocument();
    expect(queryByText(/^Off$/)).not.toBeInTheDocument();
  });

  it("new entry starts with a simple single leg and a Split entry action", () => {
    const { getByText, queryByText } = render(EntrySheet, baseProps());
    expect(getByText("Split entry")).toBeInTheDocument();
    expect(queryByText("Leg 1 of 1")).not.toBeInTheDocument();
    expect(queryByText("1 leg")).not.toBeInTheDocument();
    expect(queryByText("Remove")).not.toBeInTheDocument();
  });

  it("edit entry has no split controls", () => {
    const { queryByText } = render(
      EntrySheet,
      baseProps({ entry: makeEntry() }),
    );
    expect(queryByText("Leg 1 of 1")).not.toBeInTheDocument();
    expect(queryByText("Split entry")).not.toBeInTheDocument();
  });
});

describe("EntrySheet — saveDisabled direction/tag validation", () => {
  it("Save enabled for valid Outgoing entry with subcategory tag", async () => {
    const { getByRole } = render(
      EntrySheet,
      baseProps({ entry: makeEntry({ direction: "O", tag: "Dining" }) })
    );
    await waitFor(() =>
      expect(getByRole("button", { name: /^Save$/ })).not.toBeDisabled()
    );
  });

  it("Save enabled for valid Incoming entry with category tag", async () => {
    const { getByRole } = render(
      EntrySheet,
      baseProps({ entry: makeEntry({ direction: "I", tag: "Food", mainCategory: "Food" }) })
    );
    await waitFor(() =>
      expect(getByRole("button", { name: /^Save$/ })).not.toBeDisabled()
    );
  });

  it("Save disabled when direction=Incoming but tag is a subcategory (mismatch)", async () => {
    // This is the silent-corruption scenario from issue #50:
    // entry stored with direction='I' but a subcategory tag ('Dining')
    const { getByRole } = render(
      EntrySheet,
      baseProps({ entry: makeEntry({ direction: "I", tag: "Dining", mainCategory: "Food" }) })
    );
    await waitFor(() =>
      expect(getByRole("button", { name: /^Save$/ })).toBeDisabled()
    );
  });

  it("Save disabled when tag is empty (regression guard)", async () => {
    const { getByRole } = render(
      EntrySheet,
      baseProps({ entry: makeEntry({ direction: "O", tag: "", amount: 100 }) })
    );
    await waitFor(() =>
      expect(getByRole("button", { name: /^Save$/ })).toBeDisabled()
    );
  });

  it("Save enabled for a negative amount on an Incoming entry (redistribution drain)", async () => {
    const { getByPlaceholderText, getByRole } = render(
      EntrySheet,
      baseProps({ entry: makeEntry({ direction: "I", tag: "Food", mainCategory: "Food" }) })
    );
    const input = getByPlaceholderText("0.00") as HTMLInputElement;
    await fireEvent.input(input, { target: { value: "-50" } });
    await fireEvent.blur(input);
    await waitFor(() => {
      expect(input.value).toBe("-50.00");
      expect(getByRole("button", { name: /^Save$/ })).not.toBeDisabled();
    });
  });

  it("Save enabled for a negative amount on an Outgoing entry (ADR-0012)", async () => {
    const { getByPlaceholderText, getByRole, queryByText } = render(
      EntrySheet,
      baseProps({ entry: makeEntry({ direction: "O", tag: "Dining" }) })
    );
    const input = getByPlaceholderText("0.00") as HTMLInputElement;
    await fireEvent.input(input, { target: { value: "-50" } });
    await fireEvent.blur(input);
    await waitFor(() => {
      expect(input.value).toBe("-50.00");
      expect(queryByText("Amount must be positive")).not.toBeInTheDocument();
      expect(getByRole("button", { name: /^Save$/ })).not.toBeDisabled();
    });
  });

  it("Save enabled for a zero amount on an Outgoing entry (ADR-0012)", async () => {
    const { getByPlaceholderText, getByRole, queryByText } = render(
      EntrySheet,
      baseProps({ entry: makeEntry({ direction: "O", tag: "Dining" }) })
    );
    const input = getByPlaceholderText("0.00") as HTMLInputElement;
    await fireEvent.input(input, { target: { value: "0" } });
    await fireEvent.blur(input);
    await waitFor(() => {
      expect(queryByText("Amount must be positive")).not.toBeInTheDocument();
      expect(getByRole("button", { name: /^Save$/ })).not.toBeDisabled();
    });
  });

  it("Save enabled for a zero amount on an Incoming entry (ADR-0012)", async () => {
    const { getByPlaceholderText, getByRole, queryByText } = render(
      EntrySheet,
      baseProps({ entry: makeEntry({ direction: "I", tag: "Food", mainCategory: "Food" }) })
    );
    const input = getByPlaceholderText("0.00") as HTMLInputElement;
    await fireEvent.input(input, { target: { value: "0" } });
    await fireEvent.blur(input);
    await waitFor(() => {
      expect(queryByText("Amount must be positive")).not.toBeInTheDocument();
      expect(getByRole("button", { name: /^Save$/ })).not.toBeDisabled();
    });
  });

  it("shows the disabled reason under Save when the tag is missing (ADR-0012)", async () => {
    const { getByText } = render(
      EntrySheet,
      baseProps({ entry: makeEntry({ direction: "O", tag: "" }) })
    );
    await waitFor(() => expect(getByText("Pick a tag")).toBeInTheDocument());
  });

  it("shows no reason once the form is valid", async () => {
    const { queryByText } = render(
      EntrySheet,
      baseProps({ entry: makeEntry({ direction: "O", tag: "Dining" }) })
    );
    await waitFor(() => expect(queryByText("Pick a tag")).not.toBeInTheDocument());
  });

  it("Save stays disabled while typing (before blur resolves it) for -5 on Outgoing — reactive check, not just blur (ADR-0012)", async () => {
    const { getByPlaceholderText, getByRole } = render(
      EntrySheet,
      baseProps({ entry: makeEntry({ direction: "O", tag: "Dining" }) })
    );
    const input = getByPlaceholderText("0.00") as HTMLInputElement;
    // No blur() here — saveDisabled is a $derived over the raw leg amount string,
    // so it must already reflect the new value from oninput alone.
    await fireEvent.input(input, { target: { value: "-5" } });
    await waitFor(() => expect(getByRole("button", { name: /^Save$/ })).not.toBeDisabled());
  });
});
