import "dotenv/config";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import { z } from "zod";
import { requireUser } from "./services/auth.js";
import { pool } from "./services/database.js";
import { checkRealtime } from "./services/realtime.js";
import linkRoutes from "./routes/linkRoutes.js";

const app = express();
const aiGatewayBaseUrl = process.env.NEON_AI_GATEWAY_BASE_URL;
const aiGatewayToken = process.env.NEON_AI_GATEWAY_TOKEN;
const functionHostSuffix = process.env.NEON_FUNCTION_HOST_SUFFIX;
const branchId = process.env.NEON_BRANCH_ID;

if (!aiGatewayBaseUrl || !aiGatewayToken) {
  throw new Error("NEON_AI_GATEWAY_BASE_URL and NEON_AI_GATEWAY_TOKEN are required");
}

if (!functionHostSuffix || !branchId) {
  throw new Error("NEON_FUNCTION_HOST_SUFFIX and NEON_BRANCH_ID are required");
}

const aiBaseUrl = new URL(aiGatewayBaseUrl);
const allowedOrigin = new URL(process.env.BASE_URL ?? "http://localhost:3000").origin;
const chatRequestSchema = z.object({
  model: z.string().min(1).max(100),
  messages: z.array(
    z.object({
      role: z.enum(["system", "user", "assistant"]),
      content: z.string().max(8000),
    }),
  ).min(1).max(50),
  max_tokens: z.number().int().positive().max(4096).optional(),
}).strict();

app.disable("x-powered-by");
app.use(helmet());
app.use(cors({ origin: allowedOrigin, credentials: true }));
app.use(express.json({ limit: "1mb" }));

app.get("/health", (_req, res) => {
  res.json({ ok: true });
});

app.get("/api/db/health", async (_req, res, next) => {
  try {
    const { rows } = await pool.query("SELECT 1 AS ok");
    res.json({ ok: rows[0]?.ok === 1 });
  } catch (error) {
    next(error);
  }
});

app.get("/api/auth/health", async (_req, res, next) => {
  try {
    const response = await fetch(process.env.NEON_AUTH_JWKS_URL, {
      signal: AbortSignal.timeout(10000),
    });

    if (!response.ok) {
      res.status(502).json({ ok: false, error: "Neon Auth JWKS request failed" });
      return;
    }

    const jwks = await response.json();
    if (!Array.isArray(jwks.keys) || jwks.keys.length === 0) {
      res.status(502).json({ ok: false, error: "Neon Auth returned an invalid JWKS" });
      return;
    }

    res.json({ ok: true, keyCount: jwks.keys.length });
  } catch (error) {
    next(error);
  }
});

app.get("/api/me", requireUser, (req, res) => {
  res.json({ id: req.user.id });
});

app.get("/api/ai/models", async (_req, res, next) => {
  try {
    const url = new URL("/v1/models", aiBaseUrl);
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${aiGatewayToken}` },
      signal: AbortSignal.timeout(15000),
    });
    const payload = await response.json();
    res.status(response.status).json(payload);
  } catch (error) {
    next(error);
  }
});

app.post("/api/ai/chat", requireUser, async (req, res, next) => {
  const parsed = chatRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid chat request", details: parsed.error.issues });
    return;
  }

  try {
    const url = new URL("/v1/chat/completions", aiBaseUrl);
    const response = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${aiGatewayToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(parsed.data),
      signal: AbortSignal.timeout(30000),
    });
    const payload = await response.json();
    res.status(response.status).json(payload);
  } catch (error) {
    next(error);
  }
});

app.get("/api/functions/hello", async (_req, res, next) => {
  try {
    const suffix = functionHostSuffix.replace(/^\.+/, "");
    const functionUrl = new URL(`https://${branchId}-hello.${suffix}`);
    const response = await fetch(functionUrl, { signal: AbortSignal.timeout(15000) });
    const body = await response.text();
    res.status(response.status).type(response.headers.get("content-type") ?? "text/plain").send(body);
  } catch (error) {
    next(error);
  }
});

app.get("/api/realtime/health", async (_req, res, next) => {
  try {
    res.json(await checkRealtime());
  } catch (error) {
    next(error);
  }
});

app.use(linkRoutes);

app.use((error, _req, res, _next) => {
  console.error("API request failed:", error);
  if (res.headersSent) {
    return;
  }

  if (error.code === "P2002") {
    res.status(409).json({ error: "A link with this code already exists" });
    return;
  }

  const statusCode = Number.isInteger(error.statusCode)
    ? error.statusCode
    : Number.isInteger(error.status) && error.status >= 400 && error.status < 500
      ? error.status
      : 500;
  const message = statusCode < 500 ? error.message : "Internal server error";
  res.status(statusCode).json({ error: message });
});

export default app;
