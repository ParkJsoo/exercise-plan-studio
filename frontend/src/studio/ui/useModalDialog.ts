import { useLayoutEffect, type RefObject } from 'react';

// The caller owns dismissal policy and focus targets. Close the original
// node on teardown, even if the ref already points at a different dialog.
export function useModalDialog(ref: RefObject<HTMLDialogElement | null>, active = true) {
  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!active || !dialog) return;
    dialog.showModal();
    return () => dialog.close();
  }, [ref, active]);
}
