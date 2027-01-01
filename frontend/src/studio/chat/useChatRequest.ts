import { useCallback, useLayoutEffect, useRef, useState } from 'react';

type Outcome<T> = {kind: 'success'; value: T} | {kind: 'failure'} | {kind: 'cancelled'};
type Job = {controller: AbortController; timer: number};

// A timeout lets the owner offer a fallback. Explicit cancellation, a change
// of context or unmount invalidates all results, even for a non-abortable task.
export function useChatRequest(timeoutMs: number) {
  const current = useRef<Job | null>(null);
  const [busy, setBusy] = useState(false);

  const invalidate = useCallback(() => {
    const job = current.current;
    if (!job) return false;
    current.current = null;
    window.clearTimeout(job.timer);
    job.controller.abort();
    return true;
  }, []);

  useLayoutEffect(() => () => { invalidate(); }, [invalidate]);

  const cancel = useCallback(() => {
    if (!invalidate()) return false;
    setBusy(false);
    return true;
  }, [invalidate]);

  async function run<T>(task: (signal: AbortSignal) => Promise<T>): Promise<Outcome<T>> {
    if (current.current) return {kind: 'cancelled'};
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);
    const job = {controller, timer};
    current.current = job;
    setBusy(true);
    try {
      const value = await task(controller.signal);
      controller.signal.throwIfAborted();
      return current.current === job ? {kind: 'success', value} : {kind: 'cancelled'};
    } catch {
      return {kind: current.current === job ? 'failure' : 'cancelled'};
    } finally {
      window.clearTimeout(timer);
      if (current.current === job) {
        current.current = null;
        setBusy(false);
      }
    }
  }
  return {busy, cancel, run, pending: () => current.current !== null};
}
