import type { subscribe } from "../pgSubscriber";

const subscribeMock: jest.MockedFunction<typeof subscribe> = jest.fn();
const never = new AbortController().signal;

let manager: typeof import("../notificationManager");

/** Deliver a notification through the most recent subscription. */
const notify = (name: string) => subscribeMock.mock.lastCall![1](name);

async function isPending(promise: Promise<void>) {
  const pending = Symbol();
  return (await Promise.race([promise, Promise.resolve(pending)])) === pending;
}

beforeEach(() => {
  subscribeMock.mockReset().mockResolvedValue(undefined);
  // Every test gets a manager without subscription or waiters
  jest.isolateModules(() => {
    jest.doMock("../pgSubscriber", () => ({ subscribe: subscribeMock }));
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    manager = require("../notificationManager");
  });
});

describe("initNotificationManager", () => {
  it("shares one subscription", async () => {
    await Promise.all([
      manager.initNotificationManager(),
      manager.initNotificationManager(),
    ]);
    await manager.initNotificationManager();
    expect(subscribeMock).toHaveBeenCalledTimes(1);
  });

  it("subscribes again after a failed attempt", async () => {
    subscribeMock.mockRejectedValueOnce(new Error("database down"));
    await expect(manager.initNotificationManager()).rejects.toThrow(
      "database down"
    );
    await manager.initNotificationManager();
    expect(subscribeMock).toHaveBeenCalledTimes(2);
  });

  it("subscribes again after the connection is lost, keeping waiters", async () => {
    await manager.initNotificationManager();
    const waiting = manager.waitForNotification("a", never);
    subscribeMock.mock.lastCall![2]();
    await manager.initNotificationManager();
    expect(subscribeMock).toHaveBeenCalledTimes(2);
    notify("a");
    await waiting;
  });
});

describe("waitForNotification", () => {
  beforeEach(() => manager.initNotificationManager());

  it("wakes all waiters of the notified printer only", async () => {
    const a1 = manager.waitForNotification("a", never);
    const a2 = manager.waitForNotification("a", never);
    const b = manager.waitForNotification("b", never);
    notify("a");
    await Promise.all([a1, a2]);
    expect(await isPending(b)).toBe(true);
  });

  it("rejects only the aborted waiter", async () => {
    const controller = new AbortController();
    const aborted = manager.waitForNotification("a", controller.signal);
    const other = manager.waitForNotification("a", never);
    controller.abort();
    await expect(aborted).rejects.toMatchObject({ name: "AbortError" });
    expect(await isPending(other)).toBe(true);
    notify("a");
    await other;
  });

  it("rejects right away if already aborted", async () => {
    await expect(
      manager.waitForNotification("a", AbortSignal.abort())
    ).rejects.toMatchObject({ name: "AbortError" });
  });
});
