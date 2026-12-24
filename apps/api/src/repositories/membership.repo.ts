// Keanggotaan sekolah (baris user_roles) untuk orang-orang yang dibuat oleh sekolah —
// guru, staf, orang tua. Dibatasi secara eksplisit ke ctx.schoolId: user_roles tidak
// memiliki soft delete, jadi inilah satu-satunya tempat yang menghapus baris.

import type { Types } from "mongoose";
import { Role, UserRole } from "@ruangku/db";
import type { Role as RoleKey } from "@ruangku/types/roles";
import type { TenantContext } from "../types/context.js";
import { syncUserRoleKeys } from "../services/rbac/sync-role-keys.js";

// Menghapus data seseorang (guru, staf, orang tua) juga harus mengakhiri akses
// masuk mereka ke sekolah ini. Permission di-resolve per request dari user_roles,
// sehingga perubahan langsung berlaku pada panggilan berikutnya. Role lain yang
// dimiliki user — di sini maupun di sekolah lain — tidak tersentuh.
export async function removeTenantMembership(
  ctx: TenantContext,
  userId: Types.ObjectId | null,
  roleKey: RoleKey,
): Promise<boolean> {
  if (!userId || !ctx.schoolId) return false;
  const role = await Role.findOne({ key: roleKey, schoolId: ctx.schoolId });
  if (!role) return false;
  const result = await UserRole.deleteOne({ userId, roleId: role._id, schoolId: ctx.schoolId });
  await syncUserRoleKeys(userId);
  return result.deletedCount > 0;
}

/** ID user unik yang memegang salah satu dari `roleKeys` di sekolah pemanggil. */
export async function tenantMemberUserIds(
  ctx: TenantContext,
  roleKeys: readonly RoleKey[],
): Promise<Types.ObjectId[]> {
  if (!ctx.schoolId || roleKeys.length === 0) return [];
  const roles = await Role.find({ schoolId: ctx.schoolId, key: { $in: roleKeys } }).select("_id");
  if (roles.length === 0) return [];
  const ids = (await UserRole.find({
    schoolId: ctx.schoolId,
    roleId: { $in: roles.map((r) => r._id) },
  }).distinct("userId")) as Types.ObjectId[];
  return ids;
}

/** Key role yang dipegang masing-masing user di sekolah pemanggil. */
export async function tenantRoleKeysByUser(
  ctx: TenantContext,
  userIds?: readonly Types.ObjectId[],
): Promise<Map<string, RoleKey[]>> {
  const out = new Map<string, RoleKey[]>();
  if (!ctx.schoolId) return out;
  const [roles, rows] = await Promise.all([
    Role.find({ schoolId: ctx.schoolId }).select("key"),
    UserRole.find({
      schoolId: ctx.schoolId,
      ...(userIds ? { userId: { $in: userIds } } : {}),
    }).select("userId roleId"),
  ]);
  const keyById = new Map(roles.map((r) => [r._id.toString(), r.key as RoleKey]));
  for (const row of rows) {
    const key = keyById.get(row.roleId.toString());
    if (!key) continue;
    const list = out.get(row.userId.toString()) ?? [];
    list.push(key);
    out.set(row.userId.toString(), list);
  }
  return out;
}

/** Menambahkan satu role tenant ke seorang user di sekolah pemanggil. Idempoten. */
export async function grantTenantRole(
  ctx: TenantContext,
  userId: Types.ObjectId,
  roleKey: RoleKey,
): Promise<boolean> {
  if (!ctx.schoolId) return false;
  const role = await Role.findOne({ key: roleKey, schoolId: ctx.schoolId });
  if (!role) return false;
  const result = await UserRole.updateOne(
    { userId, roleId: role._id, schoolId: ctx.schoolId },
    { $setOnInsert: { userId, roleId: role._id, schoolId: ctx.schoolId } },
    { upsert: true },
  );
  await syncUserRoleKeys(userId);
  return result.upsertedCount > 0;
}
