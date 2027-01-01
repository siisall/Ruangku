import { Types } from "mongoose";
import { School, User, UserRole, Role, SingleUseToken } from "@ruangku/db";
import { loadServerEnv } from "@ruangku/config/server";
import { AppError } from "../../utils/envelope.js";
import { generateSingleUseToken, hashSingleUseToken } from "../../utils/jwt.js";
import { auditLogger } from "../../services/audit.service.js";
import { trySendEmail } from "../../services/email/deliver.js";
import { adminTransferTtlMinutes, expiresIn } from "../../utils/token-ttl.js";
import { adminTransferTemplate } from "../../services/email/templates.js";
import { syncUserRoleKeys } from "../../services/rbac/sync-role-keys.js";

interface RequestMeta {
  ip: string | null;
  userAgent: string | null;
  requestId: string;
}

export async function initiate(
  initiator: { userId: Types.ObjectId; schoolId: Types.ObjectId; meta: RequestMeta },
  targetEmail: string,
): Promise<void> {
  const env = loadServerEnv();
  const school = await School.findById(initiator.schoolId);
  if (!school || school.status !== "active") {
    throw new AppError("NOT_FOUND", "Sekolah aktif tidak ditemukan.", 404);
  }
  if (!school.ownerUserId?.equals(initiator.userId)) {
    throw new AppError(
      "FORBIDDEN",
      "Hanya admin sekolah saat ini yang dapat memulai transfer.",
      403,
    );
  }

  const target = await User.findOne({ email: targetEmail.toLowerCase() });
  if (!target || target.deletedAt) {
    throw new AppError("NOT_FOUND", "Pengguna tujuan tidak ditemukan di sekolah ini.", 404);
  }
  // Penerima harus sudah menjadi anggota tenant ini.
  const targetMembership = await UserRole.findOne({ userId: target._id, schoolId: school._id });
  if (!targetMembership) {
    throw new AppError("FORBIDDEN", "Pengguna tujuan bukan anggota sekolah ini.", 403);
  }

  const { token, hash } = generateSingleUseToken();
  const transfer = await SingleUseToken.create({
    userId: target._id,
    purpose: "admin_transfer",
    tokenHash: hash,
    payload: {
      schoolId: school._id.toString(),
      fromUserId: initiator.userId.toString(),
      toUserId: target._id.toString(),
    },
    expiresAt: expiresIn(adminTransferTtlMinutes()),
  });

  const link = `${env.APP_URL}/admin-transfer?token=${encodeURIComponent(token)}`;
  const initiatorUser = await User.findById(initiator.userId);
  const fromName = initiatorUser
    ? `${initiatorUser.firstName} ${initiatorUser.lastName}`
    : "Admin sekolah kamu";
  const sent = await trySendEmail(
    {
      to: target.email,
      ...adminTransferTemplate(target.firstName, fromName, school.name, link),
    },
    "admin transfer",
    { schoolId: school._id.toString(), toUserId: target._id.toString() },
  );
  if (!sent) {
    // Email adalah satu-satunya cara tautan sampai ke admin baru, jadi belum ada
    // proses yang berjalan: hapus token yang gagal terkirim dan beri pesan jelas
    // (bukan 500 buram). Mencoba ulang akan menerbitkan tautan baru.
    await SingleUseToken.deleteOne({ _id: transfer._id });
    throw new AppError(
      "INTERNAL_ERROR",
      `Kami tidak dapat mengirim email ke ${target.email}, sehingga transfer belum dimulai. Coba lagi beberapa menit lagi.`,
      503,
    );
  }

  await auditLogger.log(
    {
      schoolId: school._id,
      actorId: initiator.userId,
      actorRoleAtTime: "school_admin",
      action: "admin_transfer.initiate",
      resource: "school",
      resourceId: school._id,
      after: { fromUserId: initiator.userId.toString(), toUserId: target._id.toString() },
    },
    initiator.meta,
  );
}

export async function accept(
  acceptor: { userId: Types.ObjectId; meta: RequestMeta },
  token: string,
): Promise<{ schoolId: string }> {
  const hash = hashSingleUseToken(token);
  const record = await SingleUseToken.findOne({
    purpose: "admin_transfer",
    tokenHash: hash,
    consumedAt: null,
  });
  if (!record || record.expiresAt < new Date()) {
    throw new AppError(
      "VALIDATION_ERROR",
      "Token transfer tidak valid atau sudah kedaluwarsa.",
      400,
    );
  }
  const payload = record.payload as { schoolId: string; fromUserId: string; toUserId: string };
  if (payload.toUserId !== acceptor.userId.toString()) {
    throw new AppError("FORBIDDEN", "Transfer ini ditujukan untuk pengguna lain.", 403);
  }

  const schoolId = new Types.ObjectId(payload.schoolId);
  const fromUserId = new Types.ObjectId(payload.fromUserId);
  await swapOwner(schoolId, fromUserId, acceptor.userId);

  await SingleUseToken.updateOne({ _id: record._id }, { $set: { consumedAt: new Date() } });

  await auditLogger.log(
    {
      schoolId,
      actorId: acceptor.userId,
      actorRoleAtTime: "school_admin",
      action: "admin_transfer.complete",
      resource: "school",
      resourceId: schoolId,
      before: { ownerUserId: fromUserId.toString() },
      after: { ownerUserId: acceptor.userId.toString() },
    },
    acceptor.meta,
  );

  return { schoolId: schoolId.toString() };
}

// Memindahkan role school_admin dan School.ownerUserId ke `toUserId`. Pemilik lama
// (jika diketahui) kehilangan school_admin tetapi tetap mempertahankan role lain miliknya.
async function swapOwner(
  schoolId: Types.ObjectId,
  fromUserId: Types.ObjectId | null,
  toUserId: Types.ObjectId,
): Promise<void> {
  const schoolAdminRole = await Role.findOne({ key: "school_admin", schoolId });
  if (!schoolAdminRole)
    throw new AppError("INTERNAL_ERROR", "Role school_admin tidak ditemukan.", 500);

  await UserRole.updateOne(
    { userId: toUserId, roleId: schoolAdminRole._id, schoolId },
    { $setOnInsert: { userId: toUserId, roleId: schoolAdminRole._id, schoolId } },
    { upsert: true },
  );
  if (fromUserId && !fromUserId.equals(toUserId)) {
    await UserRole.deleteOne({ userId: fromUserId, roleId: schoolAdminRole._id, schoolId });
  }
  await School.updateOne(
    { _id: schoolId },
    { $set: { ownerUserId: toUserId, updatedBy: toUserId } },
  );
  await syncUserRoleKeys(toUserId);
  if (fromUserId) await syncUserRoleKeys(fromUserId);
}

// Data yang ditampilkan halaman konfirmasi sebelum pengguna menerima. Hanya penerima
// yang dapat melihat detailnya; pengguna lain hanya tahu bahwa tautan itu bukan miliknya.
export async function preview(
  viewer: { userId: Types.ObjectId },
  token: string,
): Promise<{
  forYou: boolean;
  schoolName: string | null;
  fromName: string | null;
  expiresAt: string;
}> {
  const record = await SingleUseToken.findOne({
    purpose: "admin_transfer",
    tokenHash: hashSingleUseToken(token),
    consumedAt: null,
  });
  if (!record || record.expiresAt < new Date()) {
    throw new AppError(
      "VALIDATION_ERROR",
      "Tautan transfer ini tidak valid atau sudah kedaluwarsa.",
      400,
    );
  }
  const payload = record.payload as { schoolId: string; fromUserId: string; toUserId: string };
  const forYou = payload.toUserId === viewer.userId.toString();
  if (!forYou) {
    return { forYou, schoolName: null, fromName: null, expiresAt: record.expiresAt.toISOString() };
  }
  const [school, from] = await Promise.all([
    School.findById(payload.schoolId).select("name"),
    User.findById(payload.fromUserId).select("firstName lastName"),
  ]);
  return {
    forYou,
    schoolName: school?.name ?? null,
    fromName: from ? `${from.firstName} ${from.lastName}` : null,
    expiresAt: record.expiresAt.toISOString(),
  };
}

// Super admin memindahkan kepemilikan saat admin saat ini tidak bisa melakukannya
// (keluar dari sekolah, kehilangan akses). Penerima harus sudah menjadi anggota.
export async function force(
  actor: { userId: Types.ObjectId; meta: RequestMeta },
  schoolId: Types.ObjectId,
  targetEmail: string,
  reason: string,
): Promise<{ schoolId: string; ownerUserId: string }> {
  const school = await School.findById(schoolId);
  if (!school) throw new AppError("NOT_FOUND", "Sekolah tidak ditemukan.", 404);
  if (school.status !== "active" && school.status !== "suspended") {
    throw new AppError(
      "CONFLICT",
      "Hanya sekolah yang sudah disetujui yang memiliki admin untuk ditransfer.",
      409,
    );
  }
  const target = await User.findOne({ email: targetEmail.toLowerCase(), deletedAt: null });
  if (!target) throw new AppError("NOT_FOUND", "Tidak ada akun dengan email tersebut.", 404);
  const membership = await UserRole.findOne({ userId: target._id, schoolId: school._id });
  if (!membership) {
    throw new AppError(
      "FORBIDDEN",
      "Pengguna tersebut bukan anggota sekolah ini. Tambahkan ke sekolah terlebih dahulu.",
      403,
    );
  }
  if (school.ownerUserId?.equals(target._id)) {
    throw new AppError("CONFLICT", "Pengguna tersebut sudah menjadi pemilik sekolah ini.", 409);
  }

  const fromUserId = school.ownerUserId ?? null;
  await swapOwner(school._id, fromUserId, target._id);
  // Transfer yang sedang menunggu dari pemilik lama kini tidak berlaku lagi.
  await SingleUseToken.updateMany(
    { purpose: "admin_transfer", consumedAt: null, "payload.schoolId": school._id.toString() },
    { $set: { consumedAt: new Date() } },
  );
  await auditLogger.log(
    {
      schoolId: school._id,
      actorId: actor.userId,
      actorRoleAtTime: "super_admin",
      action: "school.force_admin_transfer",
      resource: "school",
      resourceId: school._id,
      before: { ownerUserId: fromUserId?.toString() ?? null },
      after: { ownerUserId: target._id.toString(), reason },
    },
    actor.meta,
  );
  return { schoolId: school._id.toString(), ownerUserId: target._id.toString() };
}
