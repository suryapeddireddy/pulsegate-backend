import "dotenv/config";
import { createRealtime, rawSql } from "@neon/realtime/server";

const realtimeUrl = process.env.NEON_REALTIME_URL;
const realtimeSecret = process.env.NEON_REALTIME_SECRET;
const databaseUrl = process.env.DATABASE_URL;

if (!realtimeUrl || !realtimeSecret || !databaseUrl) {
  throw new Error("NEON_REALTIME_URL, NEON_REALTIME_SECRET, and DATABASE_URL are required");
}

const database = decodeURIComponent(new URL(databaseUrl).pathname.slice(1));

export async function checkRealtime() {
  const realtime = createRealtime({
    url: realtimeUrl,
    secret: realtimeSecret,
    db: database,
  });
  let subscription;
  try {
    subscription = await realtime.subscribe(rawSql("SELECT 1::integer AS ok"));
    await subscription.awaitRows((rows) => rows.length === 1 && Number(rows[0].ok) === 1, 15000);
    const snapshot = subscription.getSnapshot();
    return { ok: snapshot.status === "live", status: snapshot.status };
  } finally {
    if (subscription) {
      subscription.unsubscribe();
    }
    realtime.close();
  }
}
