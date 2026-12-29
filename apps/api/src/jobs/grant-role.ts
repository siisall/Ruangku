// CLI sekali jalan untuk memberikan role kepada pengguna yang sudah ada. Idempoten.
//
//   pnpm --filter @ruangku/api run grant-role -- --email user@x.com --role super_admin
//   pnpm --filter @ruangku/api run grant-role -- --email a@x.com --role school_admin --school-id 65f1...c8
//
// Role platform (super_admin, user): jangan sertakan --school-id.
// Role tenant (school_admin, principal, teacher, dll.): --school-id wajib diisi.
//
// TIDAK menyentuh kata sandi pengguna. TIDAK membuat pengguna baru — gagal jika tidak ada
// akun dengan email tersebut. Untuk menjadikan pengguna sebagai admin platform, otomatis
// mengaktifkan isActive=true dan isPlatformUser=true.

import "../load-env.js"; // harus tetap paling atas: memuat file env sebelum modul lain membacanya

import { Types } from "mongoose";
import { loadServerEnv } from "@ruangku/config/server";
import { connectDb, disconnectDb, User, Role, UserRole, School } from "@ruangku/db";
import { ROLES, PLATFORM_ROLES, type Role as RoleKey } from "@ruangku/types/roles";
import { logger } from "../utils/logger.js";
import {
  seedPermissions,
  seedSuperAdminRole,
  seedUserRole,
  seedTenantRoles,
} from "../services/rbac/seed.js";
import { auditLogger } from "../services/audit.service.js";

interface CliArgs {
  email: string;
  role: RoleKey;
  schoolId: string | null;
}

function parseArgs(): CliArgs {
  const args = process.argv.slice(2);
  const get = (flag: string): string | null => {
    const i = args.indexOf(flag);
    if (i === -1) return null;
    const v = args[i + 1];
    if (!v || v.startsWith("--")) throw new Error(`Nilai tidak ditemukan untuk ${flag}`);
    return v;
  };

  const email = get("--email");
  const role = get("--role");
  const schoolId = get("--school-id");

  if (!email) throw new Error("--email wajib diisi");
  if (!role) throw new Error("--role wajib diisi");
  if (!(ROLES as readonly string[]).includes(role)) {
    throw new Error(`--role harus salah satu dari: ${ROLES.join(", ")}`);
  }

  const isPlatformRole = (PLATFORM_ROLES as readonly string[]).includes(role);
  if (isPlatformRole && schoolId) {
    throw new Error(`Role platform "${role}" TIDAK boleh dipasangkan dengan --school-id.`);
  }
  if (!isPlatformRole && !schoolId) {
    throw new Error(`Role tenant "${role}" memerlukan --school-id.`);
  }

  return { email, role: role as RoleKey, schoolId };
}

async function main(): Promise<void> {
  const { email, role, schoolId: schoolIdStr } = parseArgs();
  const env = loadServerEnv();
  await connectDb(env.MONGODB_URI);

  // Pastikan dokumen permissions + role terkait sudah ada sebelum memasang
  // keanggotaan. Ringan dan idempoten.
  await seedPermissions();
  if (role === "super_admin") await seedSuperAdminRole();
  else if (role === "user") await seedUserRole();

  const user = await User.findOne({ email: email.toLowerCase() });
  if (!user) {
    throw new Error(`Tidak ada pengguna dengan email ${email}. Daftarkan akun itu dulu.`);
  }

  let schoolId: Types.ObjectId | null = null;
  if (schoolIdStr) {
    if (!/^[0-9a-fA-F]{24}$/u.test(schoolIdStr)) {
      throw new Error(`--school-id harus berupa ObjectId hex 24 karakter, didapat: ${schoolIdStr}`);
    }
    schoolId = new Types.ObjectId(schoolIdStr);
    const school = await School.findById(schoolId);
    if (!school) throw new Error(`Tidak ada sekolah dengan id ${schoolIdStr}.`);
    // Role tenant di-seed per sekolah; pastikan sudah ada untuk sekolah ini.
    await seedTenantRoles(schoolId);
  }

  const roleDoc = await Role.findOne({ key: role, schoolId });
  if (!roleDoc) {
    throw new Error(
      `Role ${role} (schoolId=${schoolId?.toString() ?? "null"}) tidak ditemukan setelah seed.`,
    );
  }

  // Idempoten: upsert kombinasi (user, role, school).
  await UserRole.updateOne(
    { userId: user._id, roleId: roleDoc._id, schoolId },
    { $setOnInsert: { userId: user._id, roleId: roleDoc._id, schoolId } },
    { upsert: true },
  );

  // Mempromosikan ke role platform berarti pengguna dapat login dan merupakan
  // pengguna platform. Jangan ubah ini untuk pemberian role tenant — itu terpisah
  // dari flag akun dasar.
  if (role === "super_admin") {
    await User.updateOne(
      { _id: user._id },
      {
        $set: {
          isActive: true,
          isPlatformUser: true,
          emailVerifiedAt: user.emailVerifiedAt ?? new Date(),
          failedLoginAttempts: 0,
          lockedUntil: null,
        },
      },
    );
  }

  await auditLogger.log(
    {
      schoolId,
      actorId: null,
      actorRoleAtTime: "cli",
      action: "user.role.grant",
      resource: "user_role",
      resourceId: user._id,
      after: { email: user.email, role, schoolId: schoolId?.toString() ?? null },
      metadata: { source: "grant-role-cli" },
    },
    { ip: null, userAgent: "grant-role-cli", requestId: "cli" },
  );

  logger.info(
    {
      email: user.email,
      role,
      schoolId: schoolId?.toString() ?? null,
    },
    "role berhasil diberikan",
  );
  await disconnectDb();
}

main().catch((err: unknown) => {
  logger.fatal({ err: err instanceof Error ? err.message : err }, "grant-role gagal");
  process.exit(1);
});
