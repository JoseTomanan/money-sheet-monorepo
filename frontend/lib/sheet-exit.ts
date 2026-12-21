export function captureSheetExit(panel: HTMLElement | null, overlay: HTMLElement | null) {
  // Radix Presence keeps the surfaces mounted until their exit keyframes finish.
  // Start those keyframes at the values currently painted on each surface.
  if (panel) {
    const style = getComputedStyle(panel);
    const transform = style.transform;
    const opacity = style.opacity;
    panel.style.setProperty("--sheet-exit-transform", transform);
    panel.style.setProperty("--sheet-exit-opacity", opacity);
  }
  if (overlay) {
    overlay.style.setProperty("--sheet-exit-opacity", getComputedStyle(overlay).opacity);
  }
}
