/** Platform and interaction boundaries shared by sheet and page shortcuts. */
export type KeyboardContext = 'home' | 'entries' | 'bulk' | 'summary' | 'statistics' | 'entry' | 'settings';
export const KEYBOARD_CONTEXT = Symbol('keyboard context');
export function isMac() {
  return /Mac|iPhone|iPad|iPod/i.test(navigator.platform);
}

export function primaryModifier(event: KeyboardEvent) {
  return (isMac() ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey) && !event.altKey;
}

const overlaySelector = '[data-dialog-content][data-state="open"], [data-popover-content][data-state="open"], [role="alertdialog"]';

export function openOverlays() {
  return [...document.querySelectorAll<HTMLElement>(overlaySelector)];
}

export function ownsKeyboard(element: HTMLElement) {
  return openOverlays().at(-1) === element;
}

export function guardEscape(event: KeyboardEvent) {
  if (event.repeat || event.isComposing || event.keyCode === 229) event.preventDefault();
}

export function isEditable(target: EventTarget | null) {
  return target instanceof Element && !!target.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])');
}

export function pageKeyboardAvailable(event: KeyboardEvent) {
  return !event.defaultPrevented && !event.isComposing && event.keyCode !== 229 && !isEditable(event.target) && openOverlays().length === 0;
}

type NavigationDestination = 'home' | 'entries' | 'summary';
type NavigationPrefix = { until: number; context: string };
const gDestinations = new Map<string, NavigationDestination>([
  ['h', 'home'],
  ['e', 'entries'],
  ['s', 'summary'],
]);

export function installNavigationSequence(overlays: string) {
  let pending: NavigationPrefix | null = null;
  let captured: { event: KeyboardEvent; prefix: NavigationPrefix } | null = null;
  let composing = false;
  const reset = () => { pending = null; captured = null; };
  // A key consumes the prefix even if another control stops it before the
  // page handler. Only that same event can still complete the sequence.
  function captureKeydown(event: KeyboardEvent) {
    cancelForOverlay(observer.takeRecords());
    captured = pending ? { event, prefix: pending } : null;
    pending = null;
  }
  const startComposition = () => { composing = true; reset(); };
  const endComposition = () => { composing = false; reset(); };
  function cancelForOverlay(records: MutationRecord[]) {
    if (!pending || !records.length) return;
    // The overlay may have already unmounted when the records are delivered.
    if (document.querySelector(overlays) || records.some((record) =>
      [...record.addedNodes].some((node) =>
        node instanceof Element && (node.matches(overlays) || node.querySelector(overlays)),
      ),
    )) reset();
  }
  const observer = new MutationObserver(cancelForOverlay);
  observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-state', 'role'] });
  window.addEventListener('keydown', captureKeydown, true);
  window.addEventListener('focusin', reset, true);
  window.addEventListener('pointerdown', reset, true);
  window.addEventListener('blur', reset);
  window.addEventListener('compositionstart', startComposition, true);
  window.addEventListener('compositionend', endComposition, true);
  return {
    get composing() { return composing; },
    reset,
    keydown(event: KeyboardEvent, eligible: boolean, context: string): NavigationDestination | undefined {
      const prefix = captured?.event === event ? captured.prefix : null;
      reset();
      if (!eligible || composing || event.shiftKey) return;
      const key = event.key.toLowerCase();
      const now = Date.now();
      if (key === 'g') pending = { until: now + 1000, context };
      else if (prefix?.context === context && now < prefix.until) {
        const destination = gDestinations.get(key);
        if (destination) event.preventDefault();
        return destination;
      }
    },
    dispose() {
      observer.disconnect();
      window.removeEventListener('keydown', captureKeydown, true);
      window.removeEventListener('focusin', reset, true);
      window.removeEventListener('pointerdown', reset, true);
      window.removeEventListener('blur', reset);
      window.removeEventListener('compositionstart', startComposition, true);
      window.removeEventListener('compositionend', endComposition, true);
    },
  };
}

/** Page commands delegate to existing actions; no mutation or routing ownership. */
export function installPageShortcuts(actions: {
  context: () => string;
  available: () => boolean;
  canAdd: () => boolean;
  charactersEnabled: () => boolean;
  add: () => void;
  navigate: (tab: NavigationDestination) => void;
  commandMenu?: () => void;
}) {
  const sequence = installNavigationSequence(overlaySelector);
  function keydown(event: KeyboardEvent) {
    const available = actions.available() && !sequence.composing && pageKeyboardAvailable(event) && !event.repeat;
    const characters = available && actions.charactersEnabled() && !event.altKey && !event.ctrlKey && !event.metaKey;
    const destination = sequence.keydown(event, characters, actions.context());
    if (destination) { actions.navigate(destination); return; }
    if (available && !event.shiftKey && primaryModifier(event) && event.key.toLowerCase() === 'k' && actions.commandMenu) {
      event.preventDefault();
      actions.commandMenu();
      return;
    }
    if (characters && event.shiftKey && event.key.toLowerCase() === 'n' && actions.canAdd()) {
      event.preventDefault();
      actions.add();
    }
  }
  window.addEventListener('keydown', keydown);
  return {
    cancelNavigation: sequence.reset,
    dispose() {
      sequence.dispose();
      window.removeEventListener('keydown', keydown);
    },
  };
}
