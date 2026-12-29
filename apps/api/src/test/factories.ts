import { Types } from "mongoose";
import { School, User, UserRole, Role } from "@ruangku/db";
import { hashPassword } from "../utils/argon.js";
import {
  seedPermissions,
  seedSuperAdminRole,
  seedUserRole,
  seedTenantRoles,
} from "../services/rbac/seed.js";

export async function ensureBaseSeed(): Promise<void> {
  await seedPermissions();
  await seedSuperAdminRole();
  await seedUserRole();
}

export async function makeSuperAdmin(email = "super@ruangku.test", password = "Secret123!") {
  await ensureBaseSeed();
  const user = await User.create({
    email,
    passwordHash: await hashPassword(password),
    firstName: "Super",
    lastName: "Admin",
    isActive: true,
    isPlatformUser: true,
    emailVerifiedAt: new Date(),
  });
  const role = await Role.findOne({ key: "super_admin", schoolId: null });
  if (!role) throw new Error("Role super_admin tidak ditemukan");
  await UserRole.create({ userId: user._id, roleId: role._id, schoolId: null });
  return { user, password };
}

export async function makeActiveSchool(opts: {
  name: string;
  adminEmail: string;
  adminPassword?: string;
}) {
  // Seeding role tenant mencari dokumen permissions berdasarkan key — pastikan
  // permission platform sudah ada sebelum dihubungkan ke school_admin.
  await ensureBaseSeed();
  const adminPassword = opts.adminPassword ?? "Secret123!";
  const admin = await User.create({
    email: opts.adminEmail,
    passwordHash: await hashPassword(adminPassword),
    firstName: "School",
    lastName: "Admin",
    isActive: true,
    isPlatformUser: false,
    emailVerifiedAt: new Date(),
  });
  const school = await School.create({
    name: opts.name,
    type: "school",
    address: "Jl. Test No. 123",
    contactEmail: opts.adminEmail,
    contactPhone: "+62 8382 9045 858",
    expectedStudentCount: 100,
    status: "active",
    ownerUserId: admin._id,
    approvedAt: new Date(),
    locale: "id-ID",
    currency: "IDR",
  });
  await seedTenantRoles(school._id);
  const schoolAdminRole = await Role.findOne({ key: "school_admin", schoolId: school._id });
  if (!schoolAdminRole) throw new Error("Role school_admin tidak ditemukan");
  await UserRole.create({ userId: admin._id, roleId: schoolAdminRole._id, schoolId: school._id });

  return { school, admin, adminPassword };
}

export function freshObjectId(): Types.ObjectId {
  return new Types.ObjectId();
}

/** Anggota `schoolId` yang dapat login dan memegang satu role tenant. */
export async function makeMember(opts: {
  schoolId: Types.ObjectId;
  role: "principal" | "vice_principal" | "teacher" | "accountant" | "student" | "parent" | "staff";
  email: string;
  password?: string;
  firstName?: string;
}) {
  const password = opts.password ?? "Secret123!";
  const user = await User.create({
    email: opts.email,
    passwordHash: await hashPassword(password),
    firstName: opts.firstName ?? opts.role,
    lastName: "Member",
    isActive: true,
    isPlatformUser: false,
    emailVerifiedAt: new Date(),
  });
  const role = await Role.findOne({ key: opts.role, schoolId: opts.schoolId });
  if (!role) throw new Error(`Role ${opts.role} tidak ditemukan`);
  await UserRole.create({ userId: user._id, roleId: role._id, schoolId: opts.schoolId });
  return { user, password };
}
