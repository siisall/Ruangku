// Seeding idempoten untuk permission dan role level platform.
// Role level tenant di-seed per sekolah saat proses persetujuan pendaftaran.

import type { Types } from "mongoose";
import { Permission, Role, RolePermission, School } from "@ruangku/db";
import { PERMISSIONS, type Permission as PermKey } from "@ruangku/types/permissions";
import { TENANT_ROLES, type Role as RoleKey } from "@ruangku/types/roles";
import { ROLE_PERMISSIONS } from "./permissions.js";
import { logger } from "../../utils/logger.js";

const ROLE_LABEL: Record<RoleKey, { name: string; description: string }> = {
  super_admin: {
    name: "Super Admin",
    description: "Pemilik platform. Menyetujui sekolah dan mengaudit seluruh aktivitas.",
  },
  school_admin: {
    name: "Admin Sekolah",
    description: "Pemilik satu sekolah. Mengelola seluruh aspek institusi.",
  },
  principal: {
    name: "Kepala Sekolah",
    description: "Kepala akademik. Tanpa penagihan dan tanpa transfer admin.",
  },
  vice_principal: {
    name: "Wakil Kepala Sekolah",
    description: "Subset yang dapat dikonfigurasi dari kepala sekolah.",
  },
  teacher: {
    name: "Guru",
    description: "Mengelola kelas / rombel yang ditugaskan saja.",
  },
  accountant: {
    name: "Bendahara",
    description: "Biaya sekolah, penggajian, dan laporan keuangan.",
  },
  student: {
    name: "Siswa",
    description: "Melihat profil, absensi, nilai, dan tagihan milik sendiri.",
  },
  parent: {
    name: "Orang Tua / Wali",
    description: "Melihat data anak yang terhubung saja.",
  },
  staff: {
    name: "Staf",
    description: "Staf non-pengajar. Melihat absensi dan gaji milik sendiri.",
  },
  user: {
    name: "Pengguna",
    description: "Akun pendaftaran mandiri, belum terhubung ke sekolah mana pun.",
  },
};

export async function seedPermissions(): Promise<void> {
  // Satu round trip bulk daripada satu request per key.
  await Permission.bulkWrite(
    (PERMISSIONS as readonly PermKey[]).map((key) => ({
      updateOne: {
        filter: { key },
        update: { $setOnInsert: { key }, $set: { description: humanise(key) } },
        upsert: true,
      },
    })),
    { ordered: false },
  );
  logger.info({ count: PERMISSIONS.length }, "permissions seeded");
}

export async function seedSuperAdminRole(): Promise<void> {
  const meta = ROLE_LABEL.super_admin;
  await Role.updateOne(
    { key: "super_admin", schoolId: null },
    {
      $setOnInsert: { key: "super_admin", schoolId: null },
      $set: { name: meta.name, description: meta.description, isSystem: true },
    },
    { upsert: true },
  );
  await wireRolePermissions("super_admin", null);
  logger.info("super_admin role seeded");
}

// `user` adalah role level platform (schoolId: null) yang diberikan ke setiap
// akun pendaftaran mandiri saat signup agar resolveUserPermissions mengembalikan
// hasil non-null dan user dapat login.
export async function seedUserRole(): Promise<void> {
  const meta = ROLE_LABEL.user;
  await Role.updateOne(
    { key: "user", schoolId: null },
    {
      $setOnInsert: { key: "user", schoolId: null },
      $set: { name: meta.name, description: meta.description, isSystem: true },
    },
    { upsert: true },
  );
  await wireRolePermissions("user", null);
  logger.info("user role seeded");
}

export async function seedTenantRoles(
  schoolId: Types.ObjectId,
  permIds?: PermissionIds,
): Promise<void> {
  const ids = permIds ?? (await loadPermissionIds());
  // Role tidak saling bergantung, jadi hubungkan secara paralel.
  await Promise.all(
    TENANT_ROLES.map(async (key) => {
      const meta = ROLE_LABEL[key];
      const role = await Role.findOneAndUpdate(
        { key, schoolId },
        {
          $setOnInsert: { key, schoolId },
          $set: { name: meta.name, description: meta.description, isSystem: true },
        },
        { upsert: true, returnDocument: "after" },
      );
      await wireRolePermissions(key, schoolId, ids, role?._id);
    }),
  );
  logger.info({ schoolId: schoolId.toString() }, "tenant roles seeded");
}

// Menghubungkan ulang permission default ke seluruh role tenant sekolah yang sudah disetujui.
// Tanpa ini, role tenant hanya di-seed sekali saat persetujuan, sehingga permission yang
// ditambahkan ke ROLE_PERMISSIONS belakangan tidak akan sampai ke sekolah lama.
// Bersifat aditif saja (upsert) — tidak pernah mencabut izin — sehingga aman tiap boot.
// Diproses beberapa sekolah per batch dengan satu bulk write per role agar boot tetap cepat
// terhadap database remote (sebelumnya memakan ~4 detik per sekolah di Atlas).
export async function syncExistingTenantRoles(): Promise<{ schools: number }> {
  const schools = await School.find({ status: { $in: ["active", "suspended"] } }).select("_id");
  const ids = await loadPermissionIds();
  const BATCH = 8;
  for (let i = 0; i < schools.length; i += BATCH) {
    await Promise.all(
      schools.slice(i, i + BATCH).map((school) => seedTenantRoles(school._id, ids)),
    );
  }
  return { schools: schools.length };
}

type PermissionIds = Map<string, Types.ObjectId>;

async function loadPermissionIds(): Promise<PermissionIds> {
  const perms = await Permission.find({}).select("_id key");
  return new Map(perms.map((p) => [p.key, p._id]));
}

async function wireRolePermissions(
  key: RoleKey,
  schoolId: Types.ObjectId | null,
  permIds?: PermissionIds,
  knownRoleId?: Types.ObjectId,
): Promise<void> {
  const roleId = knownRoleId ?? (await Role.findOne({ key, schoolId }).select("_id"))?._id;
  if (!roleId) return;

  const ids = permIds ?? (await loadPermissionIds());
  const ops = ROLE_PERMISSIONS[key]
    .map((permKey) => ids.get(permKey))
    .filter((id): id is Types.ObjectId => Boolean(id))
    .map((permissionId) => ({
      updateOne: {
        filter: { roleId, permissionId },
        update: { $setOnInsert: { roleId, permissionId } },
        upsert: true,
      },
    }));

  if (ops.length > 0) {
    await RolePermission.bulkWrite(ops, { ordered: false });
  }
}

function humanise(key: string): string {
  return key
    .split(":")
    .map((part) => part.replace(/_/gu, " "))
    .join(" — ");
}
