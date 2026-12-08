import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, fireEvent, waitFor } from "@testing-library/svelte";
import Settings from "./Settings.svelte";
import { ConnectionError, UnauthorizedError } from "../../lib/adapter-real";

const mockSetConnection = vi.hoisted(() => vi.fn());
const mockConnection = vi.hoisted(() => ({ current: null as { gasUrl: string; apiSecret: string } | null }));
const mockValidateConnection = vi.hoisted(() => vi.fn().mockResolvedValue(undefined));

vi.mock("../../lib/connection.svelte", () => ({
  connection: mockConnection,
  setConnection: mockSetConnection,
}));

// Settings delegates error → copy mapping to the adapter's real userMessage —
// only the selected adapter is mocked here.
vi.mock("../../lib/api", async () => {
  const real = await vi.importActual<typeof import("../../lib/adapter-real")>("../../lib/adapter-real");
  return {
    gateway: () => ({ validateConnection: mockValidateConnection }),
    userMessage: real.userMessage,
  };
});

function baseProps(overrides: Record<string, unknown> = {}) {
  return { onsaved: vi.fn(), ...overrides };
}

describe("Settings form", () => {
  beforeEach(() => {
    mockSetConnection.mockClear();
    mockConnection.current = null;
  });

  it("offers an accessible character-shortcuts switch with its explanation", async () => {
    const view = render(Settings, baseProps());
    const preference = view.getByRole('switch', { name: 'Enable character shortcuts' });
    expect(preference).toHaveAccessibleDescription(/Saved for this browser\/device/);
    expect(preference).toBeChecked();
    await fireEvent.click(preference);
    expect(preference).not.toBeChecked();
    await fireEvent.click(preference);
    expect(preference).toBeChecked();
  });

  it("retains the switch state and reports a storage failure", async () => {
    const view = render(Settings, baseProps());
    const preference = view.getByRole('switch', { name: 'Enable character shortcuts' });
    const storage = vi.spyOn(Storage.prototype, 'setItem').mockImplementationOnce(() => { throw new Error('storage unavailable'); });
    await fireEvent.click(preference);
    expect(preference).toBeChecked();
    expect(view.getByRole('alert')).toHaveTextContent('Could not save this preference');
    storage.mockRestore();
  });

  it("renders a GAS URL input and an API secret input", () => {
    const { getByLabelText } = render(Settings, baseProps());
    expect(getByLabelText(/GAS URL/i)).toBeInTheDocument();
    expect(getByLabelText(/API Secret/i)).toBeInTheDocument();
  });

  it("API secret input is masked (type=password) by default", () => {
    const { getByLabelText } = render(Settings, baseProps());
    expect(getByLabelText(/API Secret/i)).toHaveAttribute("type", "password");
  });

  it("show/hide toggle switches secret input to type=text", async () => {
    const { getByLabelText, getByRole } = render(Settings, baseProps());
    const toggle = getByRole("button", { name: /show|hide/i });
    await fireEvent.click(toggle);
    expect(getByLabelText(/API Secret/i)).toHaveAttribute("type", "text");
  });

  it("show/hide toggle switches back to type=password on second click", async () => {
    const { getByLabelText, getByRole } = render(Settings, baseProps());
    const toggle = getByRole("button", { name: /show|hide/i });
    await fireEvent.click(toggle);
    await fireEvent.click(toggle);
    expect(getByLabelText(/API Secret/i)).toHaveAttribute("type", "password");
  });

  it("Save button is disabled when both fields are empty", () => {
    const { getByRole } = render(Settings, baseProps());
    expect(getByRole("button", { name: /save/i })).toBeDisabled();
  });

  it("Save button is disabled when only GAS URL is filled", async () => {
    const { getByLabelText, getByRole } = render(Settings, baseProps());
    await fireEvent.input(getByLabelText(/GAS URL/i), { target: { value: "https://fake.example" } });
    expect(getByRole("button", { name: /save/i })).toBeDisabled();
  });

  it("Save button is disabled when only API Secret is filled", async () => {
    const { getByLabelText, getByRole } = render(Settings, baseProps());
    await fireEvent.input(getByLabelText(/API Secret/i), { target: { value: "secret" } });
    expect(getByRole("button", { name: /save/i })).toBeDisabled();
  });

  it("Save button is enabled when both fields are non-empty", async () => {
    const { getByLabelText, getByRole } = render(Settings, baseProps());
    await fireEvent.input(getByLabelText(/GAS URL/i), { target: { value: "https://fake.example" } });
    await fireEvent.input(getByLabelText(/API Secret/i), { target: { value: "secret" } });
    expect(getByRole("button", { name: /save/i })).not.toBeDisabled();
  });

  it("clicking Save calls setConnection with trimmed values", async () => {
    const onsaved = vi.fn();
    const { getByLabelText, getByRole } = render(Settings, baseProps({ onsaved }));
    await fireEvent.input(getByLabelText(/GAS URL/i), { target: { value: "  https://fake.example  " } });
    await fireEvent.input(getByLabelText(/API Secret/i), { target: { value: "  my-secret  " } });
    await fireEvent.click(getByRole("button", { name: /save/i }));
    expect(mockSetConnection).toHaveBeenCalledWith({
      gasUrl: "https://fake.example",
      apiSecret: "my-secret",
    });
  });

  it("clicking Save fires the onsaved callback", async () => {
    const onsaved = vi.fn();
    const { getByLabelText, getByRole } = render(Settings, baseProps({ onsaved }));
    await fireEvent.input(getByLabelText(/GAS URL/i), { target: { value: "https://fake.example" } });
    await fireEvent.input(getByLabelText(/API Secret/i), { target: { value: "secret" } });
    await fireEvent.click(getByRole("button", { name: /save|checking/i }));
    await waitFor(() => expect(onsaved).toHaveBeenCalledOnce());
  });

  it('keeps Connection uncommitted during validation and after refusal, then commits a successful retry', async () => {
    let reject!: (error: Error) => void;
    mockValidateConnection.mockReturnValueOnce(new Promise<void>((_resolve, no) => { reject = no; }));
    const props = baseProps();
    const view = render(Settings, props);
    await fireEvent.input(view.getByLabelText(/GAS URL/i), { target: { value: 'https://validation.example/exec' } });
    await fireEvent.input(view.getByLabelText(/API Secret/i), { target: { value: 'test' } });
    await fireEvent.click(view.getByRole('button', { name: /save/i }));
    expect(mockSetConnection).not.toHaveBeenCalled();
    expect(props.onsaved).not.toHaveBeenCalled();
    reject(new UnauthorizedError('Secret rejected'));
    await view.findByText(/Secret rejected/);
    expect(mockSetConnection).not.toHaveBeenCalled();
    expect(props.onsaved).not.toHaveBeenCalled();
    expect(view.getByLabelText(/GAS URL/i)).toHaveValue('https://validation.example/exec');
    await fireEvent.click(view.getByRole('button', { name: /save/i }));
    await waitFor(() => expect(props.onsaved).toHaveBeenCalledOnce());
    expect(mockSetConnection).toHaveBeenCalledExactlyOnceWith({ gasUrl: 'https://validation.example/exec', apiSecret: 'test' });
  });

  it("prefills inputs from connection.current when set", () => {
    mockConnection.current = { gasUrl: "https://existing.url", apiSecret: "existing-secret" };
    const { getByLabelText } = render(Settings, baseProps());
    expect(getByLabelText(/GAS URL/i)).toHaveValue("https://existing.url");
    expect(getByLabelText(/API Secret/i)).toHaveValue("existing-secret");
  });

  // ── Cycle 6: error copy is sourced from the adapter's userMessage, not
  // re-mapped locally via instanceof ────────────────────────────────────────
  describe("error messaging (sourced from adapter userMessage)", () => {
    async function attemptSave() {
      const { getByLabelText, getByRole, findByText } = render(Settings, baseProps());
      await fireEvent.input(getByLabelText(/GAS URL/i), { target: { value: "https://fake.example" } });
      await fireEvent.input(getByLabelText(/API Secret/i), { target: { value: "secret" } });
      await fireEvent.click(getByRole("button", { name: /save/i }));
      return { findByText };
    }

    it("shows the auth-rejected message when validateConnection rejects with UnauthorizedError", async () => {
      mockValidateConnection.mockRejectedValueOnce(new UnauthorizedError("nope"));
      const { findByText } = await attemptSave();
      await findByText(/Secret rejected — make sure the secret and the GAS URL are from the same copy of the sheet\./);
    });

    it("shows the unreachable-URL message when validateConnection rejects with ConnectionError", async () => {
      mockValidateConnection.mockRejectedValueOnce(new ConnectionError("offline"));
      const { findByText } = await attemptSave();
      await findByText(/Couldn't reach that URL — check the GAS web-app URL and try again\./);
    });

    it("shows the generic fallback when validateConnection rejects with a plain Error", async () => {
      mockValidateConnection.mockRejectedValueOnce(new Error("boom"));
      const { findByText } = await attemptSave();
      await findByText(/Something went wrong\. Check the URL and secret and try again\./);
    });
  });
});
