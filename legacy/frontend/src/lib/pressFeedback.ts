/** Pointer-only visual feedback for the root or matching controls within it. */
export function pressFeedback(root: HTMLElement, controls?: string) {
  let press: { control: HTMLElement; pointer: number } | null = null;
  const capture = controls !== undefined;

  function clear() {
    if (press) delete press.control.dataset.pressed;
    press = null;
  }
  function down(event: PointerEvent) {
    if (!event.isPrimary || event.button !== 0 || !(event.target instanceof Element)) return;
    const control = controls === undefined ? root : event.target.closest(controls);
    if (!(control instanceof HTMLElement) || control.matches(':disabled, [aria-disabled="true"]')) return;
    clear();
    press = { control, pointer: event.pointerId };
    control.dataset.pressed = '';
  }
  function move(event: PointerEvent) {
    if (event.pointerId !== press?.pointer) return;
    const rect = press.control.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) clear();
  }
  function end(event: PointerEvent) {
    if (event.pointerId === press?.pointer) clear();
  }

  root.addEventListener('pointerdown', down, capture);
  root.addEventListener('pointermove', move, capture);
  root.addEventListener('pointerleave', end);
  root.addEventListener('lostpointercapture', end, capture);
  window.addEventListener('pointerup', end);
  window.addEventListener('pointercancel', end);
  window.addEventListener('blur', clear);
  return { destroy() {
    clear();
    root.removeEventListener('pointerdown', down, capture);
    root.removeEventListener('pointermove', move, capture);
    root.removeEventListener('pointerleave', end);
    root.removeEventListener('lostpointercapture', end, capture);
    window.removeEventListener('pointerup', end);
    window.removeEventListener('pointercancel', end);
    window.removeEventListener('blur', clear);
  } };
}
