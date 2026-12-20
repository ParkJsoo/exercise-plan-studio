import { useLayoutEffect, useRef, type KeyboardEvent } from 'react';

// Capture before the old controls become inert. Only an explicit cancellation
// returns to the opener. A completed transition has its own focus destination.
export function useTransitionFocus(open: boolean, dismiss: () => void) {
  const panel = useRef<HTMLElement>(null);
  const opener = useRef<HTMLButtonElement | null>(null);
  const returning = useRef(false);

  useLayoutEffect(() => {
    if (open) {
      panel.current?.focus({preventScroll:true});
      panel.current?.scrollIntoView({block:'start'});
    } else {
      if (returning.current && opener.current?.isConnected) opener.current.focus();
      returning.current = false;
      opener.current = null;
    }
  }, [open]);

  // Saving removes the focused save button. This can also happen before the
  // password dialog closes. Leave focus alone when another control has it.
  useLayoutEffect(() => {
    if (open && document.activeElement===document.body && !document.querySelector('dialog[open]')) {
      panel.current?.focus({preventScroll:true});
    }
  });

  function remember(button: HTMLButtonElement) {
    opener.current = button;
  }
  function cancel() {
    returning.current = true;
    dismiss();
  }
  function onKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.key !== 'Escape' || event.nativeEvent.isComposing) return;
    event.preventDefault();
    cancel();
  }
  return {remember, cancel, panelProps:{ref:panel, tabIndex:-1, onKeyDown}};
}
