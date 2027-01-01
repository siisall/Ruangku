import { type Types } from "mongoose";
import { School, User, UserRole, Role, Notification, AuditLog } from "@ruangku/db";
import type { SignupSchoolInput, QuickSignupSchoolInput } from "@ruangku/validation/schools";
import { AppError } from "../../utils/envelope.js";
import { hashPassword } from "../../utils/argon.js";
import { auditLogger } from "../../services/audit.service.js";
import { sendEmail } from "../../services/email/index.js";
import {
  schoolPendingTemplate,
  schoolApprovedTemplate,
  schoolRejectedTemplate,
} from "../../services/email/templates.js";
import { seedTenantRoles } from "../../services/rbac/seed.js";
import { sendVerificationEmail } from "../auth/auth.service.js";
import { loadServerEnv } from "@ruangku/config/server";
import { logger } from "../../utils/logger.js";
import { forgetSchoolStatus } from "../../services/school-status.js";

interface RequestMeta {
  ip: string | null;
  userAgent: string | null;
  requestId: string;
}

// Email dan notifikasi in-app yang dikirim setelah perubahan tersimpan di database.
// Gangguan penyedia tidak boleh mengubah signup / persetujuan / penolakan yang sudah
// selesai menjadi 500 (pemanggil akan mencoba ulang dan terkena CONFLICT) atau melewati
// langkah setelahnya, jadi kegagalan cukup dicatat ke log dan alur tetap berjalan.
async function afterSignup(label: string, run: () => Promise<unknown>): Promise<void> {
  try {
    await run();
  } catch (err) {
    logger.error({ err }, label);
  }
}

export async function signup(input: SignupSchoolInput, meta: RequestMeta) {
  const existingUser = await User.findOne({ email: input.admin.email.toLowerCase() });
  if (existingUser) {
    throw new AppError("CONFLICT", "Akun dengan email ini sudah terdaftar.", 409);
  }

  const passwordHash = await hashPassword(input.admin.password);

  const adminUser = await User.create({
    email: input.admin.email.toLowerCase(),
    passwordHash,
    firstName: input.admin.firstName,
    lastName: input.admin.lastName,
    isActive: false,
    isPlatformUser: false,
    emailVerifiedAt: null,
  });

  const school = await School.create({
    name: input.institutionName,
    type: input.institutionType,
    address: input.address,
    contactEmail: input.contactEmail.toLowerCase(),
    contactPhone: input.contactPhone,
    expectedStudentCount: input.expectedStudentCount,
    status: "pending_approval",
    ownerUserId: adminUser._id,
    createdBy: adminUser._id,
    updatedBy: adminUser._id,
  });

  // Email verifikasi langsung dikirim agar admin bisa membuktikan alamat emailnya
  // sementara kami meninjau pengajuan.
  await afterSignup("signup verification email failed", () => sendVerificationEmail(adminUser._id));

  await afterSignup("signup pending email failed", () =>
    sendEmail({
      to: adminUser.email,
      ...schoolPendingTemplate(adminUser.firstName, school.name),
    }),
  );

  // Beri tahu semua super admin.
  const superAdminRole = await Role.findOne({ key: "super_admin", schoolId: null });
  if (superAdminRole) {
    const superAdminMemberships = await UserRole.find({ roleId: superAdminRole._id });
    for (const m of superAdminMemberships) {
      await Notification.create({
        schoolId: null,
        userId: m.userId,
        type: "school.signup",
        title: "Pengajuan sekolah baru",
        body: `${school.name} (${school.type}) menunggu peninjauan.`,
        link: `/platform/schools/${school._id.toString()}`,
      });
    }
  }

  await auditLogger.log(
    {
      schoolId: school._id,
      actorId: adminUser._id,
      actorRoleAtTime: "school_admin",
      action: "school.signup",
      resource: "school",
      resourceId: school._id,
      after: { name: school.name, status: school.status, ownerUserId: adminUser._id.toString() },
    },
    meta,
  );

  return { school, adminUser };
}

// Pendaftaran sekolah cepat setelah OAuth. Pengguna yang memanggil sudah terautentikasi
// (biasanya lewat login Google) dan menjadi pemilik / calon school_admin sekolah.
// Kata sandi tidak diminta karena pengguna sudah memiliki sesi.
export async function quickSignup(
  input: QuickSignupSchoolInput,
  actor: { userId: Types.ObjectId; meta: RequestMeta },
) {
  const owner = await User.findById(actor.userId);
  if (!owner || owner.deletedAt) {
    throw new AppError("UNAUTHENTICATED", "Akun tidak aktif.", 401);
  }

  // Tolak jika pengguna ini sudah memiliki sekolah yang belum ditolak —
  // satu akun tidak bisa mendaftarkan dua sekolah sekaligus. Mereka tetap bisa
  // bergabung ke sekolah lewat undangan admin setelah alur itu tersedia.
  const existingOwned = await School.findOne({
    ownerUserId: owner._id,
    status: { $in: ["pending_approval", "active", "suspended"] },
  });
  if (existingOwned) {
    throw new AppError(
      "CONFLICT",
      "Akun kamu sudah terhubung ke sebuah sekolah. Hubungi dukungan untuk menambahkan sekolah lain.",
      409,
    );
  }

  const school = await School.create({
    name: input.institutionName,
    type: input.institutionType,
    address: input.address,
    contactEmail: input.contactEmail.toLowerCase(),
    contactPhone: input.contactPhone,
    expectedStudentCount: input.expectedStudentCount,
    status: "pending_approval",
    ownerUserId: owner._id,
    createdBy: owner._id,
    updatedBy: owner._id,
  });

  await afterSignup("quick signup email failed", async () => {
    await sendEmail({
      to: owner.email,
      ...schoolPendingTemplate(owner.firstName, school.name),
    });
  });

  await afterSignup("quick signup notification failed", async () => {
    const superAdminRole = await Role.findOne({ key: "super_admin", schoolId: null });
    if (!superAdminRole) return;
    const superAdminMemberships = await UserRole.find({ roleId: superAdminRole._id });
    for (const membership of superAdminMemberships) {
      await Notification.create({
        schoolId: null,
        userId: membership.userId,
        type: "school.signup",
        title: "Pengajuan sekolah baru",
        body: `${school.name} (${school.type}) menunggu peninjauan.`,
        link: `/platform/schools/${school._id.toString()}`,
      });
    }
  });

  await auditLogger.log(
    {
      schoolId: school._id,
      actorId: owner._id,
      actorRoleAtTime: "user",
      action: "school.signup.quick",
      resource: "school",
      resourceId: school._id,
      after: { name: school.name, status: school.status, ownerUserId: owner._id.toString() },
    },
    actor.meta,
  );

  return { school, owner };
}

export async function listPendingSchools() {
  return School.find({ status: "pending_approval" }).sort({ createdAt: -1 });
}

export async function approveSchool(
  schoolId: Types.ObjectId,
  actor: { userId: Types.ObjectId; meta: RequestMeta },
) {
  const env = loadServerEnv();
  const school = await School.findById(schoolId);
  if (!school) throw new AppError("NOT_FOUND", "Sekolah tidak ditemukan.", 404);
  if (school.status !== "pending_approval") {
    throw new AppError(
      "CONFLICT",
      `Tidak dapat menyetujui sekolah dengan status "${school.status}".`,
      409,
    );
  }
  if (!school.ownerUserId) {
    throw new AppError("CONFLICT", "Sekolah belum memiliki akun pemilik.", 409);
  }

  await seedTenantRoles(school._id);
  const schoolAdminRole = await Role.findOne({ key: "school_admin", schoolId: school._id });
  if (!schoolAdminRole) {
    throw new AppError("INTERNAL_ERROR", "Role school_admin tidak ditemukan setelah seed.", 500);
  }

  const before = school.toObject();
  school.status = "active";
  school.approvedAt = new Date();
  school.approvedBy = actor.userId;
  school.updatedBy = actor.userId;
  await school.save();
  forgetSchoolStatus(school._id);

  // Persetujuan menandakan super admin memercayai pengajuan — tandai email sudah
  // terverifikasi sekaligus agar admin bisa langsung masuk tanpa harus mengeklik
  // tautan verifikasi terlebih dahulu.
  await User.updateOne(
    { _id: school.ownerUserId },
    { $set: { isActive: true, emailVerifiedAt: new Date() } },
  );
  await UserRole.updateOne(
    { userId: school.ownerUserId, roleId: schoolAdminRole._id, schoolId: school._id },
    {
      $setOnInsert: {
        userId: school.ownerUserId,
        roleId: schoolAdminRole._id,
        schoolId: school._id,
      },
    },
    { upsert: true },
  );

  const admin = await User.findById(school.ownerUserId);
  if (admin) {
    await afterSignup("approval email failed", () =>
      sendEmail({
        to: admin.email,
        ...schoolApprovedTemplate(admin.firstName, school.name, `${env.APP_URL}/login`),
      }),
    );
    await Notification.create({
      schoolId: school._id,
      userId: admin._id,
      type: "school.approved",
      title: "Sekolah kamu sudah aktif",
      body: "Pengajuan sekolah Ruangku kamu telah disetujui.",
      link: "/app",
    });
  }

  await auditLogger.log(
    {
      schoolId: school._id,
      actorId: actor.userId,
      actorRoleAtTime: "super_admin",
      action: "school.approve",
      resource: "school",
      resourceId: school._id,
      before,
      after: school.toObject(),
    },
    actor.meta,
  );

  return school;
}

export async function rejectSchool(
  schoolId: Types.ObjectId,
  reason: string,
  actor: { userId: Types.ObjectId; meta: RequestMeta },
) {
  const school = await School.findById(schoolId);
  if (!school) throw new AppError("NOT_FOUND", "Sekolah tidak ditemukan.", 404);
  if (school.status !== "pending_approval") {
    throw new AppError(
      "CONFLICT",
      `Tidak dapat menolak sekolah dengan status "${school.status}".`,
      409,
    );
  }

  const before = school.toObject();
  school.status = "rejected";
  school.rejectedAt = new Date();
  school.rejectedReason = reason;
  school.updatedBy = actor.userId;
  await school.save();
  forgetSchoolStatus(school._id);

  // Soft-delete akun admin (sekolahnya tidak pernah aktif). Muat datanya dulu:
  // hook soft-delete menyembunyikannya dari setiap query setelah itu, sehingga
  // email penolakan tidak akan pernah terkirim jika dimuat belakangan.
  if (school.ownerUserId) {
    const admin = await User.findById(school.ownerUserId);
    await User.updateOne(
      { _id: school.ownerUserId },
      { $set: { isActive: false, deletedAt: new Date() } },
    );
    if (admin) {
      await afterSignup("rejection email failed", () =>
        sendEmail({
          to: admin.email,
          ...schoolRejectedTemplate(admin.firstName, school.name, reason),
        }),
      );
    }
  }

  await auditLogger.log(
    {
      schoolId: school._id,
      actorId: actor.userId,
      actorRoleAtTime: "super_admin",
      action: "school.reject",
      resource: "school",
      resourceId: school._id,
      before,
      after: school.toObject(),
      metadata: { reason },
    },
    actor.meta,
  );

  return school;
}

export async function suspendSchool(
  schoolId: Types.ObjectId,
  reason: string,
  actor: { userId: Types.ObjectId; meta: RequestMeta },
) {
  const school = await School.findById(schoolId);
  if (!school) throw new AppError("NOT_FOUND", "Sekolah tidak ditemukan.", 404);
  if (school.status !== "active") {
    throw new AppError(
      "CONFLICT",
      `Tidak dapat menangguhkan sekolah dengan status "${school.status}".`,
      409,
    );
  }
  const before = school.toObject();
  school.status = "suspended";
  school.suspendedAt = new Date();
  school.suspendedReason = reason;
  school.updatedBy = actor.userId;
  await school.save();
  // Permintaan berikutnya dari setiap anggota ditolak (requireAuth) — hapus cache sekarang.
  forgetSchoolStatus(school._id);

  // Beri tahu admin sekolah lewat notifikasi in-app.
  if (school.ownerUserId) {
    await Notification.create({
      schoolId: school._id,
      userId: school.ownerUserId,
      type: "school.suspended",
      title: "Sekolah kamu ditangguhkan",
      body: reason,
      link: "/login",
    });
  }

  await auditLogger.log(
    {
      schoolId: school._id,
      actorId: actor.userId,
      actorRoleAtTime: "super_admin",
      action: "school.suspend",
      resource: "school",
      resourceId: school._id,
      before,
      after: school.toObject(),
      metadata: { reason },
    },
    actor.meta,
  );
  return school;
}

export async function reactivateSchool(
  schoolId: Types.ObjectId,
  actor: { userId: Types.ObjectId; meta: RequestMeta },
) {
  const school = await School.findById(schoolId);
  if (!school) throw new AppError("NOT_FOUND", "Sekolah tidak ditemukan.", 404);
  if (school.status !== "suspended") {
    throw new AppError(
      "CONFLICT",
      `Tidak dapat mengaktifkan kembali sekolah dengan status "${school.status}".`,
      409,
    );
  }
  const before = school.toObject();
  school.status = "active";
  school.suspendedAt = null;
  school.suspendedReason = null;
  school.updatedBy = actor.userId;
  await school.save();
  forgetSchoolStatus(school._id);

  await auditLogger.log(
    {
      schoolId: school._id,
      actorId: actor.userId,
      actorRoleAtTime: "super_admin",
      action: "school.reactivate",
      resource: "school",
      resourceId: school._id,
      before,
      after: school.toObject(),
    },
    actor.meta,
  );
  return school;
}

export async function listAllSchools(filter: { status?: string } = {}) {
  const q: Record<string, unknown> = {};
  if (filter.status) q.status = filter.status;
  return School.find(q).sort({ createdAt: -1 }).limit(500);
}

export async function getSchoolDetail(schoolId: Types.ObjectId) {
  const school = await School.findById(schoolId);
  if (!school) throw new AppError("NOT_FOUND", "Sekolah tidak ditemukan.", 404);

  const owner = school.ownerUserId ? await User.findById(school.ownerUserId) : null;
  const approver = school.approvedBy ? await User.findById(school.approvedBy) : null;
  const memberCount = await UserRole.countDocuments({ schoolId: school._id });
  const recentActivity = await AuditLog.find({ schoolId: school._id })
    .sort({ createdAt: -1 })
    .limit(20);

  return {
    school: school.toJSON(),
    owner: owner
      ? {
          id: owner._id.toString(),
          email: owner.email,
          firstName: owner.firstName,
          lastName: owner.lastName,
          isActive: owner.isActive,
          emailVerifiedAt: owner.emailVerifiedAt,
        }
      : null,
    approver: approver
      ? {
          id: approver._id.toString(),
          email: approver.email,
          firstName: approver.firstName,
          lastName: approver.lastName,
        }
      : null,
    memberCount,
    recentActivity: recentActivity.map((a) => ({
      id: a._id.toString(),
      action: a.action,
      resource: a.resource,
      actorRoleAtTime: a.actorRoleAtTime,
      createdAt: a.createdAt,
    })),
  };
}

// Sisi pemilik: mengembalikan sekolah yang dimiliki pengguna pemanggil, jika ada.
// Dipakai oleh dasbor /welcome untuk menampilkan status pengajuan. Mengembalikan null
// bila pengguna belum pernah mengajukan sekolah — itu kondisi normal, bukan error.
export async function getOwnedSchool(userId: Types.ObjectId) {
  const schools = await School.find({
    ownerUserId: userId,
    status: { $in: ["pending_approval", "active", "suspended", "rejected"] },
  }).sort({ createdAt: -1 });
  // Pengajuan yang ditolak bisa berdampingan dengan pengajuan baru yang masih terbuka. Tampilkan yang terbuka.
  const school = schools.find((item) => item.status !== "rejected") ?? schools[0];
  if (!school) return null;
  return {
    id: school._id.toString(),
    name: school.name,
    type: school.type,
    status: school.status,
    createdAt: school.createdAt,
    approvedAt: school.approvedAt,
    rejectedAt: school.rejectedAt,
    rejectedReason: school.rejectedReason,
    suspendedAt: school.suspendedAt,
    suspendedReason: school.suspendedReason,
  };
}

export async function getPlatformStats() {
  const since = new Date();
  since.setUTCDate(1);
  since.setUTCMonth(since.getUTCMonth() - 5);
  since.setUTCHours(0, 0, 0, 0);
  const [total, pending, active, suspended, rejected, recentSignups, signupsByMonth] =
    await Promise.all([
      School.countDocuments({}),
      School.countDocuments({ status: "pending_approval" }),
      School.countDocuments({ status: "active" }),
      School.countDocuments({ status: "suspended" }),
      School.countDocuments({ status: "rejected" }),
      School.find({}).sort({ createdAt: -1 }).limit(5),
      School.aggregate<{ _id: string; total: number }>([
        { $match: { createdAt: { $gte: since } } },
        {
          $group: {
            _id: { $dateToString: { format: "%Y-%m", date: "$createdAt" } },
            total: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
      ]),
    ]);
  return {
    counts: { total, pending, active, suspended, rejected },
    recentSignups: recentSignups.map((s) => ({
      id: s._id.toString(),
      name: s.name,
      type: s.type,
      status: s.status,
      createdAt: s.createdAt,
    })),
    signupsByMonth: signupsByMonth.map((row) => ({ month: row._id, total: row.total })),
  };
}
