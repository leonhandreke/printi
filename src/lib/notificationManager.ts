import { subscribe } from "./pgSubscriber";

type Waiter = {
  resolve: () => void;
};

const waiters = new Map<string, Waiter[]>();

let subscription: Promise<void> | undefined;

function wakeWaiters(printerName: string) {
  // Wake up ALL waiters for this printer (they will compete via SKIP LOCKED)
  for (const w of waiters.get(printerName) ?? []) {
    w.resolve();
  }
  waiters.delete(printerName);
}

/**
 * Make sure we are subscribed to notifications. Must be called before
 * waitForNotification. Concurrent callers share one attempt; it is forgotten
 * on failure or connection loss so that the next call subscribes again.
 */
export function initNotificationManager(): Promise<void> {
  if (!subscription) {
    const reset = () => {
      subscription = undefined;
    };
    subscription = subscribe("printi_messages", wakeWaiters, reset).catch(
      (err) => {
        reset();
        throw err;
      }
    );
  }
  return subscription;
}

/**
 * Wait for a notification for the given printer name.
 * Returns a promise that resolves when a notification arrives.
 * The caller should use an AbortSignal to cancel if the client disconnects.
 */
export function waitForNotification(
  printerName: string,
  signal: AbortSignal
): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    // If already aborted, reject immediately
    if (signal.aborted) {
      reject(new DOMException("Aborted", "AbortError"));
      return;
    }

    const waiter: Waiter = { resolve };

    if (!waiters.has(printerName)) {
      waiters.set(printerName, []);
    }
    waiters.get(printerName)!.push(waiter);

    // Clean up on abort
    const onAbort = () => {
      const list = waiters.get(printerName);
      if (list) {
        const idx = list.indexOf(waiter);
        if (idx !== -1) list.splice(idx, 1);
        if (list.length === 0) waiters.delete(printerName);
      }
      reject(new DOMException("Aborted", "AbortError"));
    };

    signal.addEventListener("abort", onAbort, { once: true });
  });
}
