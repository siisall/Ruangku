// Helper cookie: httpOnly + Secure + SameSite=Lax.
//
// Tiga cookie yang digunakan:
// - ruangku_access  — JWT access token (httpOnly).
// - ruangku_refresh — refresh token opaque (httpOnly, TTL lebih lama).
// - ruangku_csrf    — token double-submit CSRF (dapat dibaca oleh JS;
//                     header pasangan `X-CSRF-Token` divalidasi pada request mutasi).

import { randomBytes, createHmac, timingSafeEqual } from "node:crypto";
import type { Response } from "express";
import { loadServerEnv } from "@ruangku/config/server";
import { ttlToMs } from "./jwt.js";

export const COOKIE_ACCESS = "ruangku_access";
export const COOKIE_REFRESH = "ruangku_refresh";
export const COOKIE_CSRF = "ruangku_csrf";
export const COOKIE_OAUTH = "ruangku_oauth";

interface SetOptions {
  maxAgeMs: number;
  httpOnly: boolean;
}

function baseOptions(opts: SetOptions) {
  const env = loadServerEnv();
  const isProd = env.NODE_ENV === "production";
  return {
    httpOnly: opts.httpOnly,
    secure: isProd,
    sameSite: "lax" as const,
    path: "/",
    domain: env.COOKIE_DOMAIN === "localhost" ? undefined : env.COOKIE_DOMAIN,
    // Express membaca maxAge dalam milidetik dan menulis Max-Age dalam detik.
    maxAge: opts.maxAgeMs,
  };
}

export function setAccessCookie(res: Response, token: string): void {
  const env = loadServerEnv();
  res.cookie(
    COOKIE_ACCESS,
    token,
    baseOptions({
      httpOnly: true,
      maxAgeMs: ttlToMs(env.JWT_ACCESS_TTL),
    }),
  );
}

export function setRefreshCookie(res: Response, token: string): void {
  const env = loadServerEnv();
  res.cookie(
    COOKIE_REFRESH,
    token,
    baseOptions({
      httpOnly: true,
      maxAgeMs: ttlToMs(env.JWT_REFRESH_TTL),
    }),
  );
}

export function setCsrfCookie(res: Response): string {
  const token = issueCsrfToken();
  const env = loadServerEnv();
  res.cookie(COOKIE_CSRF, token, {
    ...baseOptions({ httpOnly: false, maxAgeMs: ttlToMs(env.JWT_REFRESH_TTL) }),
    httpOnly: false,
  });
  return token;
}

export function setOAuthStateCookie(res: Response, value: string): void {
  res.cookie(COOKIE_OAUTH, value, baseOptions({ httpOnly: true, maxAgeMs: 10 * 60_000 }));
}

export function clearOAuthStateCookie(res: Response): void {
  const env = loadServerEnv();
  res.clearCookie(COOKIE_OAUTH, {
    path: "/",
    domain: env.COOKIE_DOMAIN === "localhost" ? undefined : env.COOKIE_DOMAIN,
  });
}

export function clearAuthCookies(res: Response): void {
  const env = loadServerEnv();
  const opts = {
    path: "/",
    domain: env.COOKIE_DOMAIN === "localhost" ? undefined : env.COOKIE_DOMAIN,
  };
  res.clearCookie(COOKIE_ACCESS, opts);
  res.clearCookie(COOKIE_REFRESH, opts);
  res.clearCookie(COOKIE_CSRF, opts);
}

// CSRF: double-submit stateless. Nilai cookie = HMAC(secret, random)
// berdampingan dengan nilai acaknya. Perbandingan menggunakan timing-safe equal.
export function issueCsrfToken(): string {
  const env = loadServerEnv();
  const nonce = randomBytes(16).toString("base64url");
  const secret = env.CSRF_SECRET ?? "dev-csrf-secret-not-for-production-use-32b";
  const mac = createHmac("sha256", secret).update(nonce).digest("base64url");
  return `${nonce}.${mac}`;
}

export function verifyCsrfToken(token: string | undefined): boolean {
  if (!token) return false;
  const [nonce, mac] = token.split(".");
  if (!nonce || !mac) return false;
  const env = loadServerEnv();
  const secret = env.CSRF_SECRET ?? "dev-csrf-secret-not-for-production-use-32b";
  const expected = createHmac("sha256", secret).update(nonce).digest("base64url");
  const a = Buffer.from(mac);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
