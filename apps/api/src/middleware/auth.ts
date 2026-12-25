import type { Request, RequestHandler } from "express";
import { Types } from "mongoose";
import { AppError } from "../utils/envelope.js";
import { verifyAccessToken } from "../utils/jwt.js";
import { COOKIE_ACCESS, verifyCsrfToken } from "../utils/cookies.js";
import { resolveUserPermissions } from "../services/rbac/resolver.js";
import { assertSchoolOpen } from "../services/school-status.js";
import { User } from "@ruangku/db";
import { logger } from "../utils/logger.js";

const IS_DEV = process.env.NODE_ENV !== "production";

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);
// Path lengkap. requireAuth biasanya berjalan sebagai middleware level router, di mana
// `req.path` bersifat relatif terhadap mount point router — jadi cocokkan dengan
// baseUrl + path, jangan pernah hanya memakai `req.path` saja.
const CSRF_EXEMPT_PATHS = new Set([
  "/api/v1/auth/login",
  "/api/v1/auth/refresh",
  "/api/v1/schools/signup",
]);

export function isCsrfExempt(req: Pick<Request, "baseUrl" | "path">): boolean {
  const full = `${req.baseUrl}${req.path}`.replace(/\/+$/u, "") || "/";
  return CSRF_EXEMPT_PATHS.has(full);
}

interface AuthOptions {
  // Tolak sesi yang sekolahnya tidak aktif (suspended, pending, rejected).
  // Dimatikan hanya untuk sign-out, agar anggota sekolah yang dibekukan tetap bisa
  // mengakhiri sesi dan menghapus cookie mereka.
  requireOpenSchool: boolean;
}

function authenticate({ requireOpenSchool }: AuthOptions): RequestHandler {
  return async (req, _res, next) => {
    try {
      const cookies = req.cookies as Record<string, string | undefined> | undefined;
      const token = cookies?.[COOKIE_ACCESS];
      if (!token) {
        if (IS_DEV) {
          // Diagnostik dev: membedakan browser tidak mengirim cookie dari
          // proxy yang menghapusnya. Hanya nama cookie — jangan pernah nilainya.
          logger.warn(
            {
              path: req.originalUrl.split("?")[0],
              method: req.method,
              cookieNames: cookies ? Object.keys(cookies) : [],
              hasCookieHeader: Boolean(req.headers.cookie),
            },
            "[requireAuth] no access cookie",
          );
        }
        throw new AppError("UNAUTHENTICATED", "Missing access token.", 401);
      }

      let claims;
      try {
        claims = await verifyAccessToken(token);
      } catch {
        throw new AppError("UNAUTHENTICATED", "Invalid or expired access token.", 401);
      }

      const userId = new Types.ObjectId(claims.sub);
      const schoolId = claims.sid ? new Types.ObjectId(claims.sid) : null;

      const user = await User.findById(userId);
      if (!user || !user.isActive || user.deletedAt) {
        throw new AppError("INACTIVE_ACCOUNT", "Account is inactive.", 401);
      }

      // Sesi tenant berakhir tepat saat sekolahnya tidak lagi aktif. 401
      // (bukan 403) agar klien menghapus sesi alih-alih mencoba ulang.
      if (schoolId && requireOpenSchool) await assertSchoolOpen(schoolId, 401);

      const resolved = await resolveUserPermissions(userId, schoolId);
      if (!resolved) {
        throw new AppError("FORBIDDEN", "No active roles for this context.", 403);
      }

      req.ctx = {
        userId,
        schoolId,
        role: resolved.primaryRole,
        permissions: resolved.permissions,
        ip: req.ip ?? null,
        userAgent: req.get("user-agent") ?? null,
        requestId: req.requestId,
      };

      if (MUTATING_METHODS.has(req.method) && !isCsrfExempt(req)) {
        const csrfHeader = req.header("x-csrf-token");
        if (!verifyCsrfToken(csrfHeader)) {
          throw new AppError("FORBIDDEN", "Missing or invalid CSRF token.", 403);
        }
      }

      next();
    } catch (err) {
      next(err);
    }
  };
}

export const requireAuth: RequestHandler = authenticate({ requireOpenSchool: true });

/** requireAuth khusus untuk sign-out: mengizinkan anggota sekolah yang ditangguhkan untuk keluar. */
export const requireAuthForSignOut: RequestHandler = authenticate({ requireOpenSchool: false });

/**
 * Memasang `req.ctx` jika sesi valid (beserta CSRF pada mutasi) tersedia;
 * jika tidak, lanjut secara anonim. Untuk endpoint yang melayani pengguna
 * yang sudah login maupun yang belum login.
 */
export const optionalAuth: RequestHandler = (req, res, next) => {
  void requireAuth(req, res, (err?: unknown) => {
    if (err) delete req.ctx;
    next();
  });
};
