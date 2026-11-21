const FOCUSABLE_SELECTOR = [
  'button', '[href]', 'input', 'select', 'textarea', '[contenteditable="true"]', '[tabindex]:not([tabindex="-1"])',
].join(', ');

export default function trapFocus(element: HTMLElement) {
  const { ownerDocument } = element;
  const previousElement = ownerDocument.activeElement;

  function handleKeyDown(e: KeyboardEvent) {
    if (e.key !== 'Tab') {
      return;
    }

    e.preventDefault();
    e.stopPropagation();
    focusNextWithin(element, e.shiftKey);
  }

  document.addEventListener('keydown', handleKeyDown, false);

  return () => {
    document.removeEventListener('keydown', handleKeyDown, false);

    // Text fields take the focus back on their own, and only where that does not open the on-screen keyboard
    const { activeElement, body } = ownerDocument;
    if (activeElement !== body && !element.contains(activeElement)) return;
    if (previousElement instanceof HTMLElement && previousElement.matches('button, a, [role="button"]')) {
      previousElement.focus({ preventScroll: true });
    }
  };
}

export function focusNextWithin(element: HTMLElement, isBackward?: boolean) {
  // `focus()` does nothing on a disabled or hidden element, and the next press would try the same one again
  const focusableElements = Array.from(element.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter((el) => (
    el.tabIndex >= 0 && !el.matches(':disabled') && !el.closest('[inert]')
    && el.checkVisibility({ visibilityProperty: true })
  ));
  if (!focusableElements.length) {
    return;
  }

  const currentFocusedIndex = focusableElements.findIndex((em) => em.isSameNode(document.activeElement));
  let newFocusedIndex = 0;
  if (currentFocusedIndex >= 0) {
    if (isBackward) {
      newFocusedIndex = currentFocusedIndex > 0
        ? currentFocusedIndex - 1
        : focusableElements.length - 1;
    } else {
      newFocusedIndex = currentFocusedIndex < focusableElements.length - 1
        ? currentFocusedIndex + 1
        : 0;
    }
  }

  focusableElements[newFocusedIndex].focus();
}
