const INTENT_PX = 8;
const VELOCITY_WINDOW_MS = 100;
const MIN_FLICK_TRAVEL = 32;
const FLICK_SPEED = 0.55; // CSS px per millisecond

type Sample = { y: number; time: number };
type Drag = {
  id: number; x: number; y: number; origin: number; vertical: boolean; samples: Sample[];
};

export function createAddEntrySwipe(
  nodes: () => { sheet: HTMLDivElement | null; backdrop: HTMLDivElement | null },
  close: (reducedMotion: boolean) => void,
) {
  let drag: Drag | undefined;
  let position = 0;
  let height = 1;
  let releaseAnimations: Animation[] = [];

  const opacityAt = (y: number) => Math.min(1, Math.max(0, 1 - y / height));

  function paint(y: number) {
    const { sheet, backdrop } = nodes();
    position = y;
    if (sheet) {
      sheet.style.transition = y === 0 ? '' : 'none';
      sheet.style.transform = y === 0 ? '' : `translateY(${y}px)`;
    }
    if (backdrop) {
      backdrop.style.transition = y === 0 ? '' : 'none';
      backdrop.style.opacity = y === 0 ? '' : String(opacityAt(y));
    }
  }

  function cancelRelease() {
    releaseAnimations.forEach(animation => animation.cancel());
    releaseAnimations = [];
  }

  function stop() {
    drag = undefined;
    const { sheet } = nodes();
    if (sheet && releaseAnimations.length) {
      const y = new DOMMatrix(getComputedStyle(sheet).transform).m42;
      cancelRelease();
      paint(y);
    } else cancelRelease();
  }

  function reset() {
    drag = undefined;
    cancelRelease();
    paint(0);
  }

  function settle(dismiss = false, velocity = 0) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      if (dismiss) close(true);
      else paint(0);
      return;
    }
    const from = position;
    const to = dismiss ? height : 0;
    if (from === to) {
      if (dismiss) close(false);
      return;
    }
    const { sheet, backdrop } = nodes();
    if (!sheet || !backdrop) return;
    const duration = dismiss ? 300 : 190;
    // Ease the release from the finger's speed, limiting the slope to avoid overshoot.
    const slope = Math.min(3, Math.max(0, velocity * duration / (to - from)));
    // Keeping the x coordinates at thirds makes progress linear in time,
    // preserving the drag release curve and its zero end velocity.
    const easing = `cubic-bezier(${1 / 3}, ${dismiss ? slope / 3 : 1}, ${2 / 3}, 1)`;
    const options: KeyframeAnimationOptions = { duration, easing, fill: 'both' };
    const animations = [
      sheet.animate({ transform: [`translateY(${from}px)`, `translateY(${to}px)`] }, options),
      backdrop.animate({ opacity: [opacityAt(from), opacityAt(to)] }, options),
    ];
    releaseAnimations = animations;
    void Promise.allSettled(animations.map(animation => animation.finished)).then(() => {
      if (releaseAnimations !== animations) return;
      paint(to);
      cancelRelease();
      if (dismiss) close(false);
    });
  }

  function start(event: PointerEvent) {
    const { sheet } = nodes();
    if (!sheet || drag || !event.isPrimary || event.button !== 0 ||
      (event.target as Element).closest('button, input, a, select, textarea, [contenteditable], [role="button"]')) return;
    event.preventDefault();
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    // A pull can take over the CSS entrance at its painted position.
    const y = new DOMMatrix(getComputedStyle(sheet).transform).m42;
    cancelRelease();
    height = sheet.getBoundingClientRect().height || 1;
    paint(y);
    drag = {
      id: event.pointerId, x: event.clientX, y: event.clientY, origin: position,
      vertical: false, samples: [{ y: event.clientY, time: event.timeStamp }],
    };
  }

  function move(event: PointerEvent) {
    if (!drag || drag.id !== event.pointerId) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (!drag.vertical) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < INTENT_PX) return;
      if (Math.abs(dy) <= Math.abs(dx)) {
        drag = undefined;
        settle();
        return;
      }
      drag.vertical = true;
    }
    drag.samples.push({ y: event.clientY, time: event.timeStamp });
    while (drag.samples.length > 2 && event.timeStamp - drag.samples[1].time > VELOCITY_WINDOW_MS) {
      drag.samples.shift();
    }
    // Moving above the resting position exposes the app below the sheet.
    paint(Math.max(0, Math.min(height, drag.origin + dy)));
  }

  function release(event: PointerEvent) {
    if (!drag || drag.id !== event.pointerId) return;
    const last = drag.samples.at(-1)!;
    const previous = drag.samples.at(-2);
    const first = drag.samples.find(sample => event.timeStamp - sample.time <= VELOCITY_WINDOW_MS) ?? last;
    const velocity = (last.y - first.y) / Math.max(1, event.timeStamp - first.time);
    const flick = previous && last.y > previous.y && position >= MIN_FLICK_TRAVEL && velocity >= FLICK_SPEED;
    const distance = Math.min(120, Math.max(72, height * 0.25));
    const reversedClose = drag.origin > 0 && last.y - drag.y <= -INTENT_PX;
    const dismiss = drag.vertical && !reversedClose && (position >= distance || !!flick);
    drag = undefined;
    settle(dismiss, velocity);
  }

  function cancel(event: PointerEvent) {
    if (drag?.id !== event.pointerId) return;
    drag = undefined;
    settle();
  }

  return { start, move, release, cancel, stop, reset, dispose: cancelRelease };
}
