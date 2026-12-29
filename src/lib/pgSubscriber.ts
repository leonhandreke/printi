import createSubscriber from "pg-listen";

const DATABASE_URL =
  process.env.DATABASE_URL ??
  "postgresql://postgres:password@localhost:5432/postgres";

/**
 * Listen on a channel. Rejects if the initial connection fails. Short
 * connection losses are handled by pg-listen; once it gives up, onLost is
 * called and the caller has to subscribe again.
 */
export async function subscribe(
  channel: string,
  onNotification: (payload: string) => void,
  onLost: () => void
): Promise<void> {
  const subscriber = createSubscriber(
    { connectionString: DATABASE_URL },
    { parse: (payload) => payload }
  );
  // Without close(), pg-listen would keep reconnecting in the background.
  const close = () => subscriber.close().catch(() => {});

  subscriber.notifications.on(channel, onNotification);
  subscriber.events.on("error", (err) => {
    console.error("[pgSubscriber] Connection lost:", err);
    void close();
    onLost();
  });

  try {
    await subscriber.connect();
    await subscriber.listenTo(channel);
  } catch (err) {
    void close();
    throw err;
  }
  console.log(`[pgSubscriber] Connected and listening to ${channel}`);
}
