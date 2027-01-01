import { useLayoutEffect, useRef } from 'react';
import { useChatRequest } from './useChatRequest';

export function useExplanation(turns: readonly unknown[]) {
  const request = useChatRequest(11_000);
  const log = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const panel = log.current;
    const last = panel?.lastElementChild;
    if (panel && last) {
      panel.scrollTop += last.getBoundingClientRect().top - panel.getBoundingClientRect().top - 8;
    }
  }, [turns]);
  return {...request, log};
}
