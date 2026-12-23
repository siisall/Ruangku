// Helper untuk mempersempit nilai `req.params` di Express 5.
// Di Express 5, `req.params[k]` bertipe `string | string[] | undefined`
// karena parameter wildcard / berulang bisa cocok dengan beberapa segmen.
// Rute kami selalu memvalidasi parameter dengan Zod sebelum handler berjalan,
// sehingga saat dibaca nilainya pasti berupa string tunggal — helper ini membuat
// kontrak tersebut eksplisit di batas tipe, alih-alih melakukan cast di setiap pemanggilan.

import type { Request } from "express";
import { Types } from "mongoose";
import type { TenantContext } from "../types/context.js";
import { AppError } from "./envelope.js";

// Helper penyempit tipe: `ctx.schoolId` bertipe `ObjectId | null` karena
// konteks super-admin tidak memiliki tenant. Setelah melewati `requireTenant`,
// nilainya dijamin non-null saat runtime — ini memberikan jaminan yang sama
// kepada sistem tipe.

export function tenantId(ctx: TenantContext): Types.ObjectId {
  if (!ctx.schoolId) {
    throw new AppError("TENANT_MISMATCH", "This operation requires a tenant context", 403);
  }
  return ctx.schoolId;
}

export function paramStr(req: Request, key: string): string {
  const v = req.params[key];
  if (typeof v !== "string" || v.length === 0) {
    throw new AppError("VALIDATION_ERROR", `Missing or invalid path param :${key}`, 400);
  }
  return v;
}

export function paramId(req: Request, key = "id"): Types.ObjectId {
  const v = paramStr(req, key);
  if (!Types.ObjectId.isValid(v)) {
    throw new AppError("VALIDATION_ERROR", `Path param :${key} is not a valid id`, 400);
  }
  return new Types.ObjectId(v);
}
