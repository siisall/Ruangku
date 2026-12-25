// Access-token JWT menggunakan jose (HS256). Refresh token berupa string acak opaque
// yang disimpan dalam bentuk hash di `refresh_token` — lihat services/auth/refresh.service.ts

import { SignJWT, jwtVerify, type JWTPayload } from "jose";
import { randomBytes, createHash } from "node:crypto";
import { loadServerEnv } from "@ruangku/config/server";
import { AppError } from "./envelope.js";

const TEXT_ENCODER = new TextEncoder();

function accessSecret(): Uint8Array {
  const env = loadServerEnv();
  const s = env.JWT_ACCESS_SECRET;
  if (!s) throw new AppError("INTERNAL_ERROR", "JWT_ACCESS_SECRET belum diatur", 500);
  return TEXT_ENCODER.encode(s);
}

export interface AccessTokenClaims extends JWTPayload {
  sub: string; // userId
  sid: string | null; // schoolId aktif (atau null untuk sesi super_admin)
  rol: string; // role utama
  jti: string;
}

export async function signAccessToken(
  claims: Omit<AccessTokenClaims, "iat" | "exp" | "jti">,
): Promise<string> {
  const env = loadServerEnv();
  const jti = randomBytes(16).toString("hex");
  return new SignJWT({ ...claims, jti })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuedAt()
    .setIssuer("ruangku")
    .setAudience("ruangku.web")
    .setExpirationTime(env.JWT_ACCESS_TTL)
    .sign(accessSecret());
}

export async function verifyAccessToken(token: string): Promise<AccessTokenClaims> {
  const { payload } = await jwtVerify(token, accessSecret(), {
    issuer: "ruangku",
    audience: "ruangku.web",
  });
  return payload as AccessTokenClaims;
}

// Refresh token opaque — base64url dari 64 byte acak. Disimpan dalam bentuk hash.
export function generateRefreshToken(): { token: string; hash: string } {
  const token = randomBytes(64).toString("base64url");
  const hash = createHash("sha256").update(token).digest("hex");
  return { token, hash };
}

export function hashRefreshToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function generateSingleUseToken(): { token: string; hash: string } {
  const token = randomBytes(32).toString("base64url");
  const hash = createHash("sha256").update(token).digest("hex");
  return { token, hash };
}

export function hashSingleUseToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

// Mengonversi string durasi TTL (mis. "15m", "30d", "12h", "60s") ke milidetik.
export function ttlToMs(ttl: string): number {
  const match = /^(\d+)([smhd])$/.exec(ttl.trim());
  if (!match || !match[1] || !match[2]) {
    throw new Error(`Format TTL tidak valid: "${ttl}"`);
  }
  const value = Number(match[1]);
  const multipliers: Record<string, number> = {
    s: 1_000,
    m: 60_000,
    h: 3_600_000,
    d: 86_400_000,
  };
  return value * (multipliers[match[2]] ?? 0);
}
