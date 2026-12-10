import "dotenv/config";
import Redis from "ioredis";

if (!process.env.REDIS_URL) {
  throw new Error("REDIS_URL is required");
}

export const redis = new Redis(process.env.REDIS_URL);

redis.on("error", (error) => {
  console.error(`[Redis] ${error.message}`);
});
