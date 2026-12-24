import type { RequestHandler } from "express";
import type { Permission } from "@ruangku/types/permissions";
import { AppError } from "../utils/envelope.js";

export function requirePermission(...needed: Permission[]): RequestHandler {
  return (req, _res, next) => {
    const ctx = req.ctx;
    if (!ctx) return next(new AppError("UNAUTHENTICATED", "Not authenticated.", 401));
    for (const p of needed) {
      if (!ctx.permissions.has(p)) {
        return next(new AppError("FORBIDDEN", `Missing permission: ${p}`, 403));
      }
    }
    next();
  };
}

// Lolos jika user memegang *salah satu* dari permission yang disebutkan. Berguna untuk route
// di mana beberapa role memang sah membaca resource yang sama pada scope berbeda
// (mis. guru lewat `:own_classes`, admin lewat `:all`).
export function requireAnyPermission(...allowed: Permission[]): RequestHandler {
  return (req, _res, next) => {
    const ctx = req.ctx;
    if (!ctx) return next(new AppError("UNAUTHENTICATED", "Not authenticated.", 401));
    if (!allowed.some((p) => ctx.permissions.has(p))) {
      return next(new AppError("FORBIDDEN", `Missing one of: ${allowed.join(", ")}`, 403));
    }
    next();
  };
}

export const requireSuperAdmin: RequestHandler = (req, _res, next) => {
  const ctx = req.ctx;
  if (!ctx) return next(new AppError("UNAUTHENTICATED", "Not authenticated.", 401));
  if (ctx.role !== "super_admin") {
    return next(new AppError("FORBIDDEN", "Super admin only.", 403));
  }
  next();
};

export const requireTenant: RequestHandler = (req, _res, next) => {
  const ctx = req.ctx;
  if (!ctx) return next(new AppError("UNAUTHENTICATED", "Not authenticated.", 401));
  if (!ctx.schoolId) {
    return next(new AppError("TENANT_MISMATCH", "This route requires a tenant context.", 403));
  }
  next();
};
