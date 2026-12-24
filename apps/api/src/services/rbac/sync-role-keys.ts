// Menjaga User.roleKeys tetap sinkron dengan koleksi userroles + roles.
//
// Koleksi `userroles` adalah sumber kebenaran untuk siapa memegang role apa.
// Setiap jalur API yang mengubah `userroles` WAJIB memanggil ini segera setelah
// penulisan agar cache terdenormalisasi di dokumen User tetap akurat. Proses baca
// lalu dapat langsung memakai `user.roleKeys` untuk tampilan / pencarian tanpa join.
//
// Proses baca yang kritis terhadap keamanan (middleware auth, cek permission) TETAP
// wajib melewati resolveUserPermissions() — itulah jalur berbasis join yang menjadi
// acuan penegakan API. roleKeys hanya untuk tampilan.

import type { Types } from "mongoose";
import { User, UserRole, Role } from "@ruangku/db";

export async function syncUserRoleKeys(userId: Types.ObjectId): Promise<void> {
  const memberships = await UserRole.find({ userId });
  if (memberships.length === 0) {
    await User.updateOne({ _id: userId }, { $set: { roleKeys: [] } });
    return;
  }
  const roleIds = memberships.map((m) => m.roleId);
  const roles = await Role.find({ _id: { $in: roleIds } }).select("key");
  const keyById = new Map(roles.map((r) => [r._id.toString(), r.key]));

  const roleKeys = memberships
    .map((m) => ({
      key: keyById.get(m.roleId.toString()) ?? "",
      schoolId: m.schoolId,
    }))
    .filter((r) => r.key.length > 0);

  await User.updateOne({ _id: userId }, { $set: { roleKeys } });
}

// Varian massal untuk script backfill — semantik sama, satu user per iterasi
// agar implementasi tetap sederhana. Koleksi ini kecil (user platform + anggota
// per sekolah), jadi iterasi sudah cukup.
export async function syncRoleKeysForAll(): Promise<{ updated: number }> {
  const userIds = await UserRole.distinct("userId");
  for (const id of userIds) {
    await syncUserRoleKeys(id as Types.ObjectId);
  }
  return { updated: userIds.length };
}
