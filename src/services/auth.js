import "dotenv/config";
import { createRemoteJWKSet, errors, jwtVerify } from "jose";

const authBaseUrl = process.env.NEON_AUTH_BASE_URL;
const jwksUrl = process.env.NEON_AUTH_JWKS_URL;

if (!authBaseUrl || !jwksUrl) {
  throw new Error("NEON_AUTH_BASE_URL and NEON_AUTH_JWKS_URL are required");
}

const issuer = new URL(authBaseUrl).origin;
const jwks = createRemoteJWKSet(new URL(jwksUrl));

export async function getUser(authorization) {
  const [scheme, token, extra] = authorization?.trim().split(/\s+/) ?? [];
  if (scheme !== "Bearer" || !token || extra) {
    return undefined;
  }

  try {
    const { payload } = await jwtVerify(token, jwks, {
      issuer,
      audience: issuer,
    });

    return typeof payload.sub === "string" && payload.sub.length > 0
      ? { id: payload.sub }
      : undefined;
  } catch (error) {
    if (error instanceof errors.JOSEError && !(error instanceof errors.JWKSTimeout)) {
      return undefined;
    }
    throw error;
  }
}

export async function requireUser(req, res, next) {
  try {
    const user = await getUser(req.get("authorization"));
    if (!user) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    req.user = user;
    next();
  } catch (error) {
    next(error);
  }
}
