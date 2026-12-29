import { setTimeout as sleep } from "node:timers/promises";
import { createCanvas, loadImage } from "canvas";
import { NextRequest } from "next/server";
import { Client } from "pg";
import createSubscriber from "pg-listen";
import { waitForNotification } from "@/lib/notificationManager";

// Both keep their real behaviour. The first gives us the subscriber to close,
// the second tells us when a poll has started waiting.
jest.mock("pg-listen", () => ({
  __esModule: true,
  default: jest.fn(jest.requireActual("pg-listen").default),
}));
jest.mock("@/lib/notificationManager", () => {
  const actual = jest.requireActual("@/lib/notificationManager");
  return {
    ...actual,
    waitForNotification: jest.fn(actual.waitForNotification),
  };
});

// uuid is published as ES modules only, which jest may be unable to require.
jest.mock(
  "uuid",
  () => ({ v4: jest.requireActual("node:crypto").randomUUID }),
  { virtual: true }
);

const BASE_URL =
  process.env.DATABASE_URL ??
  "postgresql://postgres:password@localhost:5432/postgres";
const SCHEMA = `nextinqueue_test_${process.pid}`;

let GET: typeof import("../route").GET;
let db: typeof import("@/lib/db");

async function admin(sql: string) {
  const client = new Client({ connectionString: BASE_URL });
  await client.connect();
  await client.query(sql);
  await client.end();
}

beforeAll(async () => {
  jest.spyOn(console, "log").mockImplementation(() => {});
  // setupDatabase() recreates the trigger, which would interfere with other
  // test files running at the same time, so use a separate schema. The URL is
  // read on import, hence the dynamic imports.
  await admin(`CREATE SCHEMA ${SCHEMA}`);
  const url = new URL(BASE_URL);
  url.searchParams.set("options", `-csearch_path=${SCHEMA}`);
  process.env.DATABASE_URL = url.toString();
  db = await import("@/lib/db");
  ({ GET } = await import("../route"));
  await db.setupDatabase();
});

afterAll(async () => {
  for (const { value } of jest.mocked(createSubscriber).mock.results) {
    await value.close();
  }
  await db?.getPool().end();
  await admin(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE`);
});

beforeEach(async () => {
  jest.mocked(waitForNotification).mockClear();
  await db.getPool().query("TRUNCATE printi_message, printi_seen");
});

const poll = (
  name: string,
  { headers, signal }: { headers?: Record<string, string>; signal?: AbortSignal } = {}
) =>
  GET(
    new NextRequest(`http://localhost:3000/api/${name}/nextinqueue`, {
      headers,
      signal,
    }),
    { params: Promise.resolve({ printerName: name }) }
  );

const png = (width: number, height: number) =>
  createCanvas(width, height).toBuffer("image/png");

const queueLength = async () =>
  (await db.getPool().query("SELECT id FROM printi_message")).rows.length;

/** Resolves once polls have started waiting `count` times. */
async function waits(count: number) {
  while (jest.mocked(waitForNotification).mock.calls.length < count) {
    await sleep(5);
  }
}

/** The number of lines in the first slice of an H58 response. */
const h58Height = async (response: Response) =>
  new Uint8Array(await response.arrayBuffer())[8];

describe("queue", () => {
  it("returns queued images right away, oldest first", async () => {
    await db.insertMessage("apples", png(8, 1));
    await db.insertMessage("pears", png(8, 2));
    await db.insertMessage("apples", png(8, 3));
    expect(await h58Height(await poll("Apples"))).toBe(1);
    expect(await h58Height(await poll("apples"))).toBe(3);
    expect(await queueLength()).toBe(1);
    expect(waitForNotification).not.toHaveBeenCalled();
  });

  it("returns an image that arrives while waiting", async () => {
    const response = poll("apples");
    await waits(1);
    await db.insertMessage("pears", png(8, 1));
    await db.insertMessage("apples", png(8, 2));
    expect(await h58Height(await response)).toBe(2);
  });

  it("gives concurrent pollers different images", async () => {
    await db.insertMessage("apples", png(8, 1));
    await db.insertMessage("apples", png(8, 2));
    const responses = await Promise.all([poll("apples"), poll("apples")]);
    const heights = await Promise.all(responses.map(h58Height));
    expect(heights.sort()).toEqual([1, 2]);
  });

  it("gives an image to only one of two waiting pollers", async () => {
    const controller = new AbortController();
    const { signal } = controller;
    const polls = [poll("apples", { signal }), poll("apples", { signal })];
    await waits(2);
    await db.insertMessage("apples", png(8, 1));
    expect((await Promise.race(polls)).status).toBe(200);
    await waits(3); // the other one goes back to waiting
    controller.abort();
    const statuses = (await Promise.all(polls)).map((r) => r.status);
    expect(statuses.sort()).toEqual([200, 499]);
  });
});

describe("giving up", () => {
  it("returns 499 on client abort and leaves later images queued", async () => {
    const controller = new AbortController();
    const response = poll("apples", { signal: controller.signal });
    await waits(1);
    controller.abort();
    expect((await response).status).toBe(499);
    await db.insertMessage("apples", png(8, 1));
    expect(await queueLength()).toBe(1);
  });

  it("returns 404 on timeout, before the printer itself gives up", async () => {
    const timeout = AbortSignal.timeout.bind(AbortSignal);
    const spy = jest
      .spyOn(AbortSignal, "timeout")
      .mockImplementation(() => timeout(50));
    try {
      expect((await poll("apples")).status).toBe(404);
      expect(spy.mock.calls[0][0]).toBeLessThan(40_000);
    } finally {
      spy.mockRestore();
    }
  });

  // Bug: the queue is checked, and the image deleted, without looking at signal
  it.failing("keeps the image if the client is already gone", async () => {
    await db.insertMessage("apples", png(8, 1));
    await poll("apples", { signal: AbortSignal.abort() });
    expect(await queueLength()).toBe(1);
  });
});

describe("output", () => {
  it.each([
    [undefined, "application/octet-stream", "h58"],
    ["*/*", "application/octet-stream", "h58"],
    ["image/png", "image/png", "png"],
    ["text/html,*/*;q=0.8", "image/png", "png"],
  ])("for Accept: %s is %s", async (accept, type, extension) => {
    await db.insertMessage("apples", png(500, 600));
    const response = await poll("apples", accept ? { headers: { accept } } : {});
    expect(response.headers.get("content-type")).toBe(type);
    expect(response.headers.get("content-disposition")).toMatch(
      new RegExp(`^inline; filename="printi-[0-9a-f-]+\\.${extension}"$`)
    );
    const body = Buffer.from(await response.arrayBuffer());
    if (extension === "png") {
      expect(await loadImage(body)).toMatchObject({ width: 384, height: 460 });
    } else {
      // Initialize, then a slice of 384 / 8 bytes by 24 lines
      expect([...body.subarray(0, 10)]).toEqual([
        0x1b, 0x40, 0x1d, 0x76, 0x30, 0, 48, 0, 24, 0,
      ]);
    }
  });

  it("is always a 576px wide PNG for printi", async () => {
    await db.insertMessage("printi", png(1152, 2000));
    const response = await poll("printi", { headers: { accept: "*/*" } });
    expect(response.headers.get("content-type")).toBe("image/png");
    expect(
      await loadImage(Buffer.from(await response.arrayBuffer()))
    ).toMatchObject({ width: 576, height: 1000 });
  });
});

describe("address book", () => {
  const seen = async () =>
    (await db.getPool().query("SELECT name, description FROM printi_seen")).rows;

  it("records printers that send a description", async () => {
    await db.insertMessage("apples", png(8, 1));
    // Header bytes are exposed as latin1
    const header = Buffer.from("Küche ☕").toString("latin1");
    await poll("Apples", { headers: { "X-Printi-Description": header } });
    expect(await seen()).toEqual([{ name: "apples", description: "Küche ☕" }]);
  });

  it("ignores printers that do not", async () => {
    await db.insertMessage("apples", png(8, 1));
    await poll("apples");
    expect(await seen()).toEqual([]);
  });
});
