// Mobile keyboards can shrink the visual viewport without resizing fixed elements.
export function fitAddEntryViewport(sheet: HTMLElement, body: HTMLElement) {
  const viewport = window.visualViewport;
  if (!viewport) return;
  let frame = 0;

  function clearFit() {
    sheet.style.removeProperty('--add-entry-viewport-height');
    sheet.style.removeProperty('--add-entry-viewport-bottom');
  }

  function fit() {
    if (!viewport || viewport.scale !== 1) return;
    const focused = document.activeElement;
    // Leave the sheet at its CSS bottom when browser chrome or overscroll changes the viewport.
    if (!focused?.matches('input, textarea') || !body.contains(focused)) {
      clearFit();
      return;
    }

    const bottom = Math.max(0, document.documentElement.clientHeight - viewport.height - viewport.offsetTop);
    sheet.style.setProperty('--add-entry-viewport-height', `${viewport.height}px`);
    sheet.style.setProperty('--add-entry-viewport-bottom', `${bottom}px`);

    const field = focused.getBoundingClientRect();
    const scrollport = body.getBoundingClientRect();
    if (field.bottom > scrollport.bottom) body.scrollTop += field.bottom - scrollport.bottom + 8;
    else if (field.top < scrollport.top) body.scrollTop -= scrollport.top - field.top + 8;
  }

  function scheduleFit() {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(fit);
  }

  fit();
  viewport.addEventListener('resize', scheduleFit);
  viewport.addEventListener('scroll', scheduleFit);
  return () => {
    cancelAnimationFrame(frame);
    viewport.removeEventListener('resize', scheduleFit);
    viewport.removeEventListener('scroll', scheduleFit);
    clearFit();
  };
}
