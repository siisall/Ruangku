// Status siklus hidup sekolah menentukan apakah anggotanya dapat menggunakannya.
// Hanya sekolah berstatus `active` yang terbuka: menangguhkan satu sekolah akan membekukan
// setiap proses masuk dan setiap sesi aktif bagi anggotanya. Super admin dan
// akun pengunjung (tanpa keanggotaan sekolah) tidak pernah melewati pemeriksaan ini.
//
// requireAuth memeriksa ini pada setiap request tenant, sehingga status di-cache di
// dalam proses selama beberapa detik. Suspend / reactivate / approve / reject memanggil
// forgetSchoolStatus(), sehingga pada satu instance API perubahan langsung berlaku;
// instance lain akan menyesuaikan dalam rentang STATUS_TTL_MS.

import type { Types } from "mongoose";
import { School } from "@ruangku/db";
import type { SchoolStatus } from "@ruangku/types/roles";
import { AppError } from "../utils/envelope.js";

const STATUS_TTL_MS = 10_000;

// `null` = sekolah sudah tidak ada (atau sudah di-soft-delete).
const cache = new Map<string, { status: SchoolStatus | null; expiresAt: number }>();

export async function schoolStatus(schoolId: Types.ObjectId): Promise<SchoolStatus | null> {
  const key = schoolId.toString();
  const hit = cache.get(key);
  if (hit && hit.expiresAt > Date.now()) return hit.status;
  const school = await School.findById(schoolId).select("status");
  const status = school ? school.status : null;
  cache.set(key, { status, expiresAt: Date.now() + STATUS_TTL_MS });
  return status;
}

export function forgetSchoolStatus(schoolId: Types.ObjectId): void {
  cache.delete(schoolId.toString());
}

export function _clearSchoolStatusCacheForTests(): void {
  cache.clear();
}

const CLOSED_MESSAGE: Record<Exclude<SchoolStatus, "active">, string> = {
  suspended:
    "This school is suspended, so sign-in is paused for everyone there. Contact the platform team to restore access.",
  pending_approval:
    "This school is still waiting for approval. You can sign in once it is approved.",
  rejected: "This school's application was rejected, so it can't be signed in to.",
};

/** Error INACTIVE_ACCOUNT yang menjelaskan alasan sekolah ditutup; null jika terbuka. */
export function closedSchoolError(
  status: SchoolStatus | null,
  httpStatus: 401 | 403,
): AppError | null {
  if (status === "active") return null;
  const message = status ? CLOSED_MESSAGE[status] : "This school is no longer available.";
  return new AppError("INACTIVE_ACCOUNT", message, httpStatus);
}

/** Melempar INACTIVE_ACCOUNT kecuali sekolah berstatus active. */
export async function assertSchoolOpen(
  schoolId: Types.ObjectId,
  httpStatus: 401 | 403,
): Promise<void> {
  const error = closedSchoolError(await schoolStatus(schoolId), httpStatus);
  if (error) throw error;
}
