import { createElement } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { useAnimatedDismissal } from "../components/ui/use-animated-dismissal";

function setup() {
  const root = createRoot(document.createElement("div"));
  const close = vi.fn();
  const startExit = vi.fn();
  const panel = document.createElement("div");
  const overlay = document.createElement("div");
  const panelExit = Promise.withResolvers<void>();
  const overlayExit = Promise.withResolvers<void>();
  panel.getAnimations = () => [{ finished: panelExit.promise } as unknown as Animation];
  overlay.getAnimations = () => [{ finished: overlayExit.promise } as unknown as Animation];

  let controls!: ReturnType<typeof useAnimatedDismissal>;
  function Dialog() {
    controls = useAnimatedDismissal(close, { current: panel }, { current: overlay });
    return null;
  }
  flushSync(() => root.render(createElement(Dialog)));
  controls.dismiss(true, startExit);
  return { root, controls, close, startExit, panelExit, overlayExit };
}

it("waits for both surfaces, even if a transition is canceled during exit", async () => {
  const { root, controls, close, startExit, panelExit, overlayExit } = setup();
  controls.dismiss(true, startExit);
  expect(startExit).toHaveBeenCalledTimes(1);
  panelExit.reject(new Error("Interrupted"));
  await Promise.resolve();
  expect(close).not.toHaveBeenCalled();
  overlayExit.resolve();
  await controls.closing.current;
  expect(close).toHaveBeenCalledTimes(1);
  root.unmount();
});

it("ignores stale completions after keyboard dismissal or unmount", async () => {
  for (const interrupt of ["keyboard", "unmount"]) {
    const { root, controls, close, panelExit, overlayExit } = setup();
    const pending = controls.closing.current;
    if (interrupt === "keyboard") controls.finishClose();
    root.unmount();
    panelExit.resolve();
    overlayExit.resolve();
    await pending;
    expect(close).toHaveBeenCalledTimes(interrupt === "keyboard" ? 1 : 0);
  }
});
