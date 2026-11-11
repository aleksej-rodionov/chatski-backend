// setTimeout fires almost immediately for delays above 2^31 - 1 milliseconds (about 24.8 days).
const MAX_TIMER_DELAY_MS = 2_147_483_647;

/**
 * Runs the callback at the given time, chaining timers for times beyond setTimeout's maximum
 * delay. Runs it right away when the time has already passed. Returns a cancel function.
 */
export function scheduleAt(time: Date, callback: () => void): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;

  const schedule = (): void => {
    const remainingMs = time.getTime() - Date.now();

    if (remainingMs <= 0) {
      callback();
      return;
    }

    timer = setTimeout(schedule, Math.min(remainingMs, MAX_TIMER_DELAY_MS));
  };

  schedule();

  return () => clearTimeout(timer);
}
