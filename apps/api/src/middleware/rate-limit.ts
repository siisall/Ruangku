import rateLimit, { ipKeyGenerator } from "express-rate-limit";

// in-memory v1. Dev mendapat batas lebih longgar agar loop cepat Fast
// Refresh / Strict Mode tidak memicu 429 pada /auth/refresh saat debugging.
// Prod tetap ketat.
const IS_PROD = process.env.NODE_ENV === "production";

export const authRateLimit = rateLimit({
  windowMs: 60_000,
  limit: IS_PROD ? 10 : 60,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { success: false, error: { code: "RATE_LIMITED", message: " Too many auth request." } },
});

export const generalRateLimit = rateLimit({
  windowMs: 60_000,
  limit: 120,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  // User yang sudah login dibatasi per akun; lainnya per IP (alamat IPv6
  // dikelompokkan per subnet via ipKeyGenerator, sesuai syarat express-rate-limit 8).
  keyGenerator: (req) => req.ctx?.userId.toString() ?? ipKeyGenerator(req.ip ?? "anonymous"),
  message: { success: false, error: { code: "RATE_LIMITED", message: "Too many requests." } },
});

export const superAdminRateLimit = rateLimit({
  windowMs: 60_000,
  limit: 60,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  keyGenerator: (req) => req.ctx?.userId.toString() ?? ipKeyGenerator(req.ip ?? "anonymous"),
});
