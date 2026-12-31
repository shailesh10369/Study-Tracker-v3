// Preserve Radix focus trapping while waiting for an intentional tap to edit.
export function touchLayout() {
  return typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse), (hover: none)').matches;
}

export function focusPanelOnTouch(event: Event) {
  if (!touchLayout() || !(event.target instanceof HTMLElement)) return;
  event.preventDefault();
  event.target.focus({ preventScroll: true });
}
