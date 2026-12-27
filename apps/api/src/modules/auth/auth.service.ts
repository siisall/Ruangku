import { randomInt } from "node:crypto";
import { type Types } from "mongoose";
import { loadServerEnv } from "@ruangku/config/server";
import { User, UserRole, Role, RefreshToken, SingleUseToken, School } from "@ruangku/db";
import type { RegisterInput } from "@ruangku/validation/auth";
import { AppError } from "../../utils/envelope.js";
import { hashPassword, verifyPassword } from "../../utils/argon.js";
import { seedUserRole } from "../../services/rbac/seed.js";
import { verifyGoogleIdToken, isGoogleSignInEnabled } from "../../services/firebase-admin.js";
import {
  signAccessToken,
  generateRefreshToken,
  hashRefreshToken,
  generateSingleUseToken,
  hashSingleUseToken,
  ttlToMs,
} from "../../utils/jwt.js";
import { resolveUserPermissions } from "../../services/rbac/resolver.js";
import { closedSchoolError, schoolStatus } from "../../services/school-status.js";
import { auditLogger } from "../../services/audit.service.js";
import { trySendEmail } from "../../services/email/deliver.js";
import { logger } from "../../utils/logger.js";
import {
  emailVerificationTtlMinutes,
  expiresIn,
  passwordResetTtlMinutes,
} from "../../utils/token-ttl.js";
import { passwordResetTemplate, verifyEmailTemplate } from "../../services/email/templates.js";
import {
  markIdentityVerified,
  recordIdentityVerification,
  syncIdentity,
} from "../../services/identity-store.js";
import type { Role as RoleKey } from "@ruangku/types/roles";
import type { AuthProvider } from "@ruangku/db";

interface RequestMeta {
  ip: string | null;
  userAgent: string | null;
  requestId: string;
}

interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

export async function login(
  email: string,
  password: string,
  meta: RequestMeta,
): Promise<{
  user: {
    id: string;
    email: string;
    firstName: string;
    lastName: string;
    role: RoleKey;
    schoolId: string | null;
    permissions: string[];
    emailVerifiedAt: Date | null;
    avatarUrl: string | null;
  };
  tokens: AuthTokens;
}> {
  const env = loadServerEnv();
  const user = await User.findOne({ email: email.toLowerCase() }).select("+passwordHash");
  if (!user) throw new AppError("UNAUTHENTICATED", "Email atau kata sandi tidak valid.", 401);

  if (user.lockedUntil && user.lockedUntil > new Date()) {
    throw new AppError("UNAUTHENTICATED", "Akun dikunci sementara. Coba lagi nanti.", 401);
  }
  // Kunci yang sudah berakhir memulai hitungan baru: percobaan yang menyebabkannya
  // tidak boleh membuat satu kesalahan berikutnya langsung mengunci akun lagi.
  const priorFailures = user.lockedUntil ? 0 : user.failedLoginAttempts;

  if (!user.passwordHash) {
    const providers = user.authProviders.filter((provider) => provider !== "password");
    const label = providers.length > 0 ? providers.join(" atau ") : "Google atau Facebook";
    throw new AppError(
      "UNAUTHENTICATED",
      `Akun ini menggunakan login ${label}. Gunakan tombol tersebut alih-alih kata sandi.`,
      401,
    );
  }

  const ok = await verifyPassword(user.passwordHash, password);
  if (!ok) {
    const attempts = priorFailures + 1;
    const lock =
      attempts >= env.LOGIN_LOCKOUT_THRESHOLD
        ? new Date(Date.now() + env.LOGIN_LOCKOUT_MINUTES * 60_000)
        : null;
    await User.updateOne(
      { _id: user._id },
      { $set: { failedLoginAttempts: attempts, lockedUntil: lock } },
    );
    throw new AppError("UNAUTHENTICATED", "Email atau kata sandi tidak valid.", 401);
  }

  if (!user.isActive) {
    throw await inactiveAccountError(user._id);
  }
  if (!user.emailVerifiedAt) {
    throw new AppError(
      "EMAIL_NOT_VERIFIED",
      "Verifikasi email Anda sebelum masuk. Gunakan tautan atau kode 6 digit yang kami kirim.",
      403,
    );
  }

  // Buka sesi di sekolah pertama (dari keanggotaan pengguna) yang aktif,
  // atau konteks platform untuk super admin dan pengunjung. Anggota yang hanya
  // terdaftar di sekolah nonaktif / belum disetujui akan ditolak.
  let memberships = await UserRole.find({ userId: user._id });
  let schoolId = await sessionSchoolId(user._id, memberships, 403);

  let resolved = await resolveUserPermissions(user._id, schoolId);
  if (!resolved && !user.isPlatformUser && memberships.length === 0) {
    // Self-heal: akun non-platform tanpa penetapan role sama sekali hampir pasti
    // berasal dari registrasi parsial atau dokumen yang diedit manual. Tetapkan role
    // platform default "user" agar bisa mencapai /welcome dan melanjutkan. Idempoten.
    await ensureDefaultUserRole(user._id);
    memberships = await UserRole.find({ userId: user._id });
    schoolId = await sessionSchoolId(user._id, memberships, 403);
    resolved = await resolveUserPermissions(user._id, schoolId);
  }
  if (!resolved) {
    throw new AppError("FORBIDDEN", "Tidak ada peran yang ditetapkan untuk pengguna ini.", 403);
  }

  await User.updateOne(
    { _id: user._id },
    { $set: { failedLoginAttempts: 0, lockedUntil: null, lastLoginAt: new Date() } },
  );

  const accessToken = await signAccessToken({
    sub: user._id.toString(),
    sid: schoolId ? schoolId.toString() : null,
    rol: resolved.primaryRole,
  });
  const refresh = await issueRefreshToken(user._id, meta);

  await auditLogger.log(
    {
      schoolId,
      actorId: user._id,
      actorRoleAtTime: resolved.primaryRole,
      action: "auth.login",
      resource: "user",
      resourceId: user._id,
      after: { lastLoginAt: new Date() },
    },
    meta,
  );

  return {
    user: {
      id: user._id.toString(),
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      role: resolved.primaryRole,
      schoolId: schoolId ? schoolId.toString() : null,
      permissions: Array.from(resolved.permissions),
      emailVerifiedAt: user.emailVerifiedAt,
      avatarUrl: user.avatarUrl ?? null,
    },
    tokens: { accessToken, refreshToken: refresh.token },
  };
}

export async function logout(
  refreshToken: string | undefined,
  ctx: { userId: Types.ObjectId; meta: RequestMeta },
): Promise<void> {
  if (refreshToken) {
    const hash = hashRefreshToken(refreshToken);
    await RefreshToken.updateOne(
      { tokenHash: hash, userId: ctx.userId, revokedAt: null },
      { $set: { revokedAt: new Date() } },
    );
  }
  await auditLogger.log(
    {
      schoolId: null,
      actorId: ctx.userId,
      actorRoleAtTime: "",
      action: "auth.logout",
      resource: "user",
      resourceId: ctx.userId,
    },
    ctx.meta,
  );
}

export async function refresh(
  refreshToken: string | undefined,
  meta: RequestMeta,
): Promise<AuthTokens> {
  if (!refreshToken) throw new AppError("UNAUTHENTICATED", "Refresh token tidak ada.", 401);
  const hash = hashRefreshToken(refreshToken);
  const existing = await RefreshToken.findOne({ tokenHash: hash });
  if (!existing || existing.revokedAt || existing.expiresAt < new Date()) {
    throw new AppError("UNAUTHENTICATED", "Refresh token tidak valid atau kedaluwarsa.", 401);
  }

  const user = await User.findById(existing.userId);
  if (!user || !user.isActive || user.deletedAt) {
    throw new AppError("INACTIVE_ACCOUNT", "Akun tidak aktif.", 401);
  }

  const memberships = await UserRole.find({ userId: user._id });
  // 401: sesi yang sekolahnya ditangguhkan berakhir alih-alih diperbarui.
  const schoolId = await sessionSchoolId(user._id, memberships, 401);

  const resolved = await resolveUserPermissions(user._id, schoolId);
  if (!resolved) throw new AppError("FORBIDDEN", "Tidak ada peran yang ditetapkan.", 403);

  const newRefresh = generateRefreshToken();
  const env = loadServerEnv();
  await RefreshToken.updateOne(
    { _id: existing._id },
    {
      $set: {
        revokedAt: new Date(),
        replacedByTokenHash: newRefresh.hash,
      },
    },
  );
  await RefreshToken.create({
    userId: user._id,
    tokenHash: newRefresh.hash,
    ip: meta.ip,
    userAgent: meta.userAgent,
    expiresAt: new Date(Date.now() + ttlToMs(env.JWT_REFRESH_TTL)),
  });

  const accessToken = await signAccessToken({
    sub: user._id.toString(),
    sid: schoolId ? schoolId.toString() : null,
    rol: resolved.primaryRole,
  });

  return { accessToken, refreshToken: newRefresh.token };
}

export async function me(userId: Types.ObjectId, schoolId: Types.ObjectId | null) {
  const user = await User.findById(userId);
  if (!user) throw new AppError("NOT_FOUND", "Pengguna tidak ditemukan.", 404);
  const resolved = await resolveUserPermissions(userId, schoolId);
  return {
    id: user._id.toString(),
    email: user.email,
    firstName: user.firstName,
    lastName: user.lastName,
    role: resolved?.primaryRole ?? null,
    schoolId: schoolId ? schoolId.toString() : null,
    permissions: resolved ? Array.from(resolved.permissions) : [],
    emailVerifiedAt: user.emailVerifiedAt,
    avatarUrl: user.avatarUrl ?? null,
  };
}

export async function forgotPassword(email: string, meta: RequestMeta): Promise<void> {
  const env = loadServerEnv();
  const user = await User.findOne({ email: email.toLowerCase() });
  if (!user) return; // Jangan bocorkan keberadaan akun.

  const { token, hash } = generateSingleUseToken();
  await SingleUseToken.create({
    userId: user._id,
    purpose: "password_reset",
    tokenHash: hash,
    expiresAt: expiresIn(passwordResetTtlMinutes()),
  });

  const link = `${env.APP_URL}/reset-password?token=${encodeURIComponent(token)}`;
  const tpl = passwordResetTemplate(user.firstName, link);
  // Best-effort: kegagalan kirim tidak boleh mengubah balasan. Error 500 di sini
  // (dan 202 untuk alamat tak dikenal) akan memberi tahu pemanggil email mana yang terdaftar.
  const sent = await trySendEmail({ to: user.email, ...tpl }, "lupa kata sandi", {
    userId: user._id.toString(),
  });

  await auditLogger.log(
    {
      schoolId: null,
      actorId: user._id,
      actorRoleAtTime: "",
      action: "auth.password_reset.request",
      resource: "user",
      resourceId: user._id,
      metadata: { email: sent ? "sent" : "failed" },
    },
    meta,
  );
}

export async function resetPassword(
  token: string,
  newPassword: string,
  meta: RequestMeta,
): Promise<void> {
  const hash = hashSingleUseToken(token);
  const record = await SingleUseToken.findOne({
    purpose: "password_reset",
    tokenHash: hash,
    consumedAt: null,
  });
  if (!record || record.expiresAt < new Date()) {
    throw new AppError("VALIDATION_ERROR", "Token reset tidak valid atau kedaluwarsa.", 400);
  }
  const passwordHash = await hashPassword(newPassword);
  await User.updateOne(
    { _id: record.userId },
    {
      $set: {
        passwordHash,
        failedLoginAttempts: 0,
        lockedUntil: null,
        emailVerifiedAt: new Date(),
      },
      // Akun OAuth-only yang mengatur kata sandi juga mendapatkan login kata sandi.
      $addToSet: { authProviders: "password" },
    },
  );
  await markIdentityVerified(record.userId.toString());
  await SingleUseToken.updateOne({ _id: record._id }, { $set: { consumedAt: new Date() } });
  // Cabut semua refresh token — paksa login ulang di setiap perangkat.
  await RefreshToken.updateMany(
    { userId: record.userId, revokedAt: null },
    { $set: { revokedAt: new Date() } },
  );
  await auditLogger.log(
    {
      schoolId: null,
      actorId: record.userId,
      actorRoleAtTime: "",
      action: "auth.password_reset.complete",
      resource: "user",
      resourceId: record.userId,
    },
    meta,
  );
}

/**
 * Menerbitkan tautan + kode verifikasi baru lalu mengirimnya melalui email. Mengembalikan
 * apakah email berhasil dikirim; kegagalan pengiriman dicatat di log, tidak dilempar, karena
 * setiap pemanggil sudah menyimpan perubahannya (signup, register) atau harus menjawab sama
 * (resend saat belum login). Resend saat sudah login mengubah `false` menjadi error yang jelas.
 */
export async function sendVerificationEmail(userId: Types.ObjectId): Promise<boolean> {
  const env = loadServerEnv();
  const user = await User.findById(userId);
  if (!user) throw new AppError("NOT_FOUND", "Pengguna tidak ditemukan.", 404);
  if (user.emailVerifiedAt) return true;

  const { token, hash } = generateSingleUseToken();
  const code = randomInt(0, 1_000_000).toString().padStart(6, "0");
  const codeHash = hashSingleUseToken(code);
  const expiresAt = expiresIn(emailVerificationTtlMinutes());
  await SingleUseToken.create({
    userId: user._id,
    purpose: "email_verification",
    tokenHash: hash,
    payload: { codeHash },
    expiresAt,
  });
  await recordIdentityVerification(user._id.toString(), hash, codeHash, expiresAt);
  const link = `${env.APP_URL}/verify?token=${encodeURIComponent(token)}`;
  const tpl = verifyEmailTemplate(user.firstName, link, code);
  return trySendEmail({ to: user.email, ...tpl }, "email verifikasi", {
    userId: user._id.toString(),
  });
}

export async function verifyEmail(token: string, meta: RequestMeta): Promise<void> {
  const hash = hashSingleUseToken(token);
  const record = await SingleUseToken.findOne({
    purpose: "email_verification",
    tokenHash: hash,
    consumedAt: null,
  });
  if (!record || record.expiresAt < new Date()) {
    throw new AppError("VALIDATION_ERROR", "Token verifikasi tidak valid atau kedaluwarsa.", 400);
  }
  await User.updateOne({ _id: record.userId }, { $set: { emailVerifiedAt: new Date() } });
  await SingleUseToken.updateMany(
    { userId: record.userId, purpose: "email_verification", consumedAt: null },
    { $set: { consumedAt: new Date() } },
  );
  await markIdentityVerified(record.userId.toString());
  await auditLogger.log(
    {
      schoolId: null,
      actorId: record.userId,
      actorRoleAtTime: "",
      action: "auth.email.verified",
      resource: "user",
      resourceId: record.userId,
    },
    meta,
  );
}

// Registrasi mandiri publik. Membuat akun `user` yang belum terafiliasi
// dengan `isActive: true` (dapat masuk setelah memverifikasi email).
export async function register(
  input: RegisterInput,
  meta: RequestMeta,
): Promise<{ id: string; email: string }> {
  const existing = await User.findOne({ email: input.email.toLowerCase() });
  if (existing) {
    throw new AppError("CONFLICT", "Akun dengan email ini sudah terdaftar.", 409);
  }

  // Peran `user` berada di level platform (schoolId: null) dan di-seed saat boot,
  // namun tetap defensif jika ini adalah panggilan pertama sebelum job boot berjalan.
  await seedUserRole();
  const userRole = await Role.findOne({ key: "user", schoolId: null });
  if (!userRole)
    throw new AppError("INTERNAL_ERROR", "Role user tidak ditemukan setelah seed.", 500);

  const passwordHash = await hashPassword(input.password);
  const created = await User.create({
    email: input.email.toLowerCase(),
    passwordHash,
    firstName: input.firstName,
    lastName: input.lastName,
    isActive: true,
    isPlatformUser: false,
    emailVerifiedAt: null,
  });

  await UserRole.create({ userId: created._id, roleId: userRole._id, schoolId: null });
  await syncIdentity({
    mongoUserId: created._id.toString(),
    email: created.email,
    emailVerifiedAt: null,
    passwordHash,
    firstName: created.firstName,
    lastName: created.lastName,
    avatarUrl: null,
  });

  await auditLogger.log(
    {
      schoolId: null,
      actorId: created._id,
      actorRoleAtTime: "user",
      action: "auth.register",
      resource: "user",
      resourceId: created._id,
      after: { email: created.email, firstName: created.firstName, lastName: created.lastName },
    },
    meta,
  );

  // Pengiriman email bersifat best-effort: kegagalan penyedia sementara tidak boleh membatalkan
  // pembuatan akun (akan membuat pengguna bingung dengan akun yang sudah tercipta tetapi tidak
  // bisa dipulihkan karena "email sudah terdaftar"). Pengguna bisa kirim ulang dari /welcome nanti.
  // Kegagalan kirim dicatat oleh sendVerificationEmail; catch ini menangani kegagalan tulis token.
  try {
    await sendVerificationEmail(created._id);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    logger.warn(
      { email: created.email, err: message },
      "[auth.register] email verifikasi gagal (akun pengguna tetap dibuat)",
    );
  }

  return { id: created._id.toString(), email: created.email };
}

// Kirim ulang saat belum login (POST /auth/verify-email/resend dengan { email }). Diam untuk
// akun tak dikenal, dihapus, ditutup, atau sudah diverifikasi agar balasan tidak pernah memberi
// tahu pemanggil apakah alamat tersebut terdaftar. Satu email per alamat per menit sebagai
// tambahan rate limit auth per-IP, agar endpoint tidak bisa dipakai membanjiri inbox orang.
const RESEND_COOLDOWN_MS = 60_000;

export async function resendVerificationByEmail(email: string, meta: RequestMeta): Promise<void> {
  const user = await User.findOne({ email: email.toLowerCase() });
  if (!user || user.emailVerifiedAt || !user.isActive) return;
  const recent = await SingleUseToken.findOne({
    userId: user._id,
    purpose: "email_verification",
    createdAt: { $gt: new Date(Date.now() - RESEND_COOLDOWN_MS) },
  });
  if (recent) return;
  await sendVerificationEmail(user._id);
  await auditLogger.log(
    {
      schoolId: null,
      actorId: user._id,
      actorRoleAtTime: "",
      action: "auth.email.verification_resent",
      resource: "user",
      resourceId: user._id,
    },
    meta,
  );
}

const PENDING_OWNER_MESSAGE =
  "Pendaftaran sekolah Anda sedang menunggu persetujuan. Anda akan menerima email setelah disetujui.";

/**
 * INACTIVE_ACCOUNT untuk akun yang ditutup. Pemilik sekolah yang masih
 * menunggu persetujuan berstatus tidak aktif sampai super admin menyetujuinya,
 * jadi diberi tahu hal tersebut alih-alih sekadar "tidak aktif". Sekolah yang
 * ditangguhkan dan ditolak memakai pesan sendiri (closedSchoolError; akun pemilik
 * yang ditolak di-soft-delete dan tidak pernah sampai ke sini).
 */
async function inactiveAccountError(userId: Types.ObjectId): Promise<AppError> {
  const pending = await School.exists({ ownerUserId: userId, status: "pending_approval" });
  return new AppError(
    "INACTIVE_ACCOUNT",
    pending ? PENDING_OWNER_MESSAGE : "Akun tidak aktif.",
    403,
  );
}

/**
 * Sekolah tempat sesi baru dibuka: sekolah pertama dari keanggotaan pengguna yang
 * berstatus aktif. Pengguna yang semua sekolahnya ditangguhkan, menunggu persetujuan,
 * atau ditolak ditolak dengan INACTIVE_ACCOUNT beserta alasannya — kecuali super admin,
 * yang kembali ke konteks platform. Tanpa keanggotaan sama sekali (pengunjung, super admin)
 * mengembalikan null.
 */
async function sessionSchoolId(
  userId: Types.ObjectId,
  memberships: readonly { schoolId: Types.ObjectId | null }[],
  httpStatus: 401 | 403,
): Promise<Types.ObjectId | null> {
  const schoolIds = memberships.flatMap((m) => (m.schoolId ? [m.schoolId] : []));
  if (schoolIds.length === 0) return null;
  const statuses = await Promise.all(schoolIds.map((id) => schoolStatus(id)));
  const open = statuses.findIndex((status) => status === "active");
  if (open >= 0) return schoolIds[open]!;
  if (memberships.some((m) => !m.schoolId)) {
    const platform = await resolveUserPermissions(userId, null);
    if (platform?.primaryRole === "super_admin") return null;
  }
  throw (
    closedSchoolError(statuses[0] ?? null, httpStatus) ??
    new AppError("INACTIVE_ACCOUNT", "Sekolah ini sedang tidak aktif.", httpStatus)
  );
}

// Menetapkan peran platform default "user" ke userId secara idempoten. Aman
// dipanggil dari mana saja; digunakan login sebagai self-heal untuk akun tanpa peran.
async function ensureDefaultUserRole(userId: Types.ObjectId): Promise<void> {
  await seedUserRole();
  const userRole = await Role.findOne({ key: "user", schoolId: null });
  if (!userRole) return;
  await UserRole.updateOne(
    { userId, roleId: userRole._id, schoolId: null },
    { $setOnInsert: { userId, roleId: userRole._id, schoolId: null } },
    { upsert: true },
  );
}

async function issueRefreshToken(
  userId: Types.ObjectId,
  meta: RequestMeta,
): Promise<{ token: string }> {
  const env = loadServerEnv();
  const { token, hash } = generateRefreshToken();
  await RefreshToken.create({
    userId,
    tokenHash: hash,
    ip: meta.ip,
    userAgent: meta.userAgent,
    expiresAt: new Date(Date.now() + ttlToMs(env.JWT_REFRESH_TTL)),
  });
  return { token };
}

// Identitas terfederasi melalui Google. Browser memperoleh Firebase ID token
// melalui signInWithPopup(GoogleAuthProvider); kita memverifikasinya, mencari atau
// membuat User yang sesuai, dan menerbitkan cookie yang sama seperti login kata sandi.
export async function googleSignIn(
  idToken: string,
  meta: RequestMeta,
): Promise<{
  user: {
    id: string;
    email: string;
    firstName: string;
    lastName: string;
    role: RoleKey;
    schoolId: string | null;
    permissions: string[];
    emailVerifiedAt: Date | null;
    avatarUrl: string | null;
    isNewUser: boolean;
  };
  tokens: AuthTokens;
}> {
  if (!isGoogleSignInEnabled()) {
    throw new AppError("INTERNAL_ERROR", "Login Google belum dikonfigurasi.", 503);
  }

  const identity = await verifyGoogleIdToken(idToken);

  // Cari berdasarkan googleId terlebih dahulu (akun yang sudah terhubung), lalu berdasarkan email.
  let user = await User.findOne({ googleId: identity.uid });
  let isNewUser = false;
  if (!user) {
    user = await User.findOne({ email: identity.email });
  }

  // Seed peran platform `user` secara defensif, seperti di register(), agar login
  // Google pertama kali tetap berhasil sebelum ada pengguna kata sandi yang dibuat.
  await seedUserRole();
  const userRole = await Role.findOne({ key: "user", schoolId: null });
  if (!userRole)
    throw new AppError("INTERNAL_ERROR", "Role user tidak ditemukan setelah seed.", 500);

  if (!user) {
    isNewUser = true;
    const { firstName, lastName } = splitFullName(identity.name, identity.email);
    user = await User.create({
      email: identity.email,
      passwordHash: null,
      authProviders: ["google"],
      googleId: identity.uid,
      firstName,
      lastName,
      avatarUrl: identity.picture,
      isActive: true,
      isPlatformUser: false,
      emailVerifiedAt: new Date(),
    });
    await UserRole.create({ userId: user._id, roleId: userRole._id, schoolId: null });
    await auditLogger.log(
      {
        schoolId: null,
        actorId: user._id,
        actorRoleAtTime: "user",
        action: "auth.google.register",
        resource: "user",
        resourceId: user._id,
        after: {
          email: user.email,
          firstName: user.firstName,
          lastName: user.lastName,
          provider: "google",
        },
      },
      meta,
    );
  } else {
    // Akun yang sudah ada mempertahankan flag isActive-nya: login penyedia tidak boleh
    // membuka kembali akun yang ditutup admin atau masih menunggu persetujuan.
    if (!user.isActive) {
      throw await inactiveAccountError(user._id);
    }
    // Pengguna yang sudah ada — hubungkan Google jika belum terhubung. Kita tidak pernah
    // menimpa akun kata sandi yang ada; kita menambahkan "google" ke authProviders.
    const updates: Record<string, unknown> = {};
    if (!user.googleId) updates.googleId = identity.uid;
    if (!user.authProviders.includes("google")) {
      updates.authProviders = [...user.authProviders, "google"];
    }
    if (!user.emailVerifiedAt) updates.emailVerifiedAt = new Date();
    if (!user.avatarUrl && identity.picture) updates.avatarUrl = identity.picture;
    if (Object.keys(updates).length > 0) {
      await User.updateOne({ _id: user._id }, { $set: updates });
      // Segarkan salinan in-memory untuk penggunaan selanjutnya.
      user = (await User.findById(user._id))!;
    }
  }

  if (!user.isActive) {
    throw await inactiveAccountError(user._id);
  }

  // Resolusi tenant aktif mengikuti login().
  const memberships = await UserRole.find({ userId: user._id });
  const schoolId = await sessionSchoolId(user._id, memberships, 403);

  const resolved = await resolveUserPermissions(user._id, schoolId);
  if (!resolved) {
    throw new AppError("FORBIDDEN", "Tidak ada peran yang ditetapkan untuk pengguna ini.", 403);
  }

  await User.updateOne(
    { _id: user._id },
    { $set: { failedLoginAttempts: 0, lockedUntil: null, lastLoginAt: new Date() } },
  );

  const accessToken = await signAccessToken({
    sub: user._id.toString(),
    sid: schoolId ? schoolId.toString() : null,
    rol: resolved.primaryRole,
  });
  const refresh = await issueRefreshToken(user._id, meta);

  await auditLogger.log(
    {
      schoolId,
      actorId: user._id,
      actorRoleAtTime: resolved.primaryRole,
      action: "auth.google.login",
      resource: "user",
      resourceId: user._id,
      after: { lastLoginAt: new Date(), provider: "google" },
    },
    meta,
  );

  return {
    user: {
      id: user._id.toString(),
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      role: resolved.primaryRole,
      schoolId: schoolId ? schoolId.toString() : null,
      permissions: Array.from(resolved.permissions),
      emailVerifiedAt: user.emailVerifiedAt,
      avatarUrl: user.avatarUrl ?? null,
      isNewUser,
    },
    tokens: { accessToken, refreshToken: refresh.token },
  };
}

export interface OAuthProfile {
  provider: "google" | "facebook";
  providerAccountId: string;
  email: string;
  firstName: string;
  lastName: string;
  avatarUrl: string | null;
}

/** Cari atau buat pengguna dari penyedia yang sudah memverifikasi alamat email. */
export async function signInWithOAuthProfile(
  profile: OAuthProfile,
  meta: RequestMeta,
): Promise<{
  user: {
    id: string;
    email: string;
    firstName: string;
    lastName: string;
    role: RoleKey;
    schoolId: string | null;
    permissions: string[];
    emailVerifiedAt: Date | null;
    avatarUrl: string | null;
    isNewUser: boolean;
  };
  tokens: AuthTokens;
}> {
  const email = profile.email.toLowerCase();
  const idField = profile.provider === "google" ? "googleId" : "facebookId";
  let user = await User.findOne({ [idField]: profile.providerAccountId });
  let isNewUser = false;
  if (!user) user = await User.findOne({ email });

  await seedUserRole();
  const userRole = await Role.findOne({ key: "user", schoolId: null });
  if (!userRole)
    throw new AppError("INTERNAL_ERROR", "Role user tidak ditemukan setelah seed.", 500);

  if (!user) {
    isNewUser = true;
    user = await User.create({
      email,
      passwordHash: null,
      authProviders: [profile.provider] satisfies AuthProvider[],
      googleId: profile.provider === "google" ? profile.providerAccountId : null,
      facebookId: profile.provider === "facebook" ? profile.providerAccountId : null,
      firstName: profile.firstName,
      lastName: profile.lastName,
      avatarUrl: profile.avatarUrl,
      isActive: true,
      isPlatformUser: false,
      emailVerifiedAt: new Date(),
    });
    await UserRole.create({ userId: user._id, roleId: userRole._id, schoolId: null });
  } else {
    // Hanya akun baru yang dibuat aktif; akun tidak aktif tetap tertutup.
    if (!user.isActive) throw await inactiveAccountError(user._id);
    const updates: Record<string, unknown> = {};
    if (!user[idField]) updates[idField] = profile.providerAccountId;
    if (!user.authProviders.includes(profile.provider)) {
      updates.authProviders = [...user.authProviders, profile.provider];
    }
    if (!user.emailVerifiedAt) updates.emailVerifiedAt = new Date();
    if (!user.avatarUrl && profile.avatarUrl) updates.avatarUrl = profile.avatarUrl;
    if (Object.keys(updates).length > 0) {
      await User.updateOne({ _id: user._id }, { $set: updates });
      user = await User.findById(user._id);
    }
  }

  if (!user) throw new AppError("INTERNAL_ERROR", "Gagal menyimpan akun.", 500);
  if (!user.isActive) throw await inactiveAccountError(user._id);

  const memberships = await UserRole.find({ userId: user._id });
  if (memberships.length === 0) {
    await UserRole.create({ userId: user._id, roleId: userRole._id, schoolId: null });
  }
  const refreshed = await UserRole.find({ userId: user._id });
  const schoolId = await sessionSchoolId(user._id, refreshed, 403);
  const resolved = await resolveUserPermissions(user._id, schoolId);
  if (!resolved) {
    throw new AppError("FORBIDDEN", "Tidak ada peran yang ditetapkan untuk pengguna ini.", 403);
  }

  await User.updateOne(
    { _id: user._id },
    { $set: { failedLoginAttempts: 0, lockedUntil: null, lastLoginAt: new Date() } },
  );
  await syncIdentity({
    mongoUserId: user._id.toString(),
    email: user.email,
    emailVerifiedAt: user.emailVerifiedAt ?? new Date(),
    passwordHash: null,
    firstName: user.firstName,
    lastName: user.lastName,
    avatarUrl: user.avatarUrl,
    provider: profile.provider,
    providerAccountId: profile.providerAccountId,
  });

  const accessToken = await signAccessToken({
    sub: user._id.toString(),
    sid: schoolId ? schoolId.toString() : null,
    rol: resolved.primaryRole,
  });
  const refresh = await issueRefreshToken(user._id, meta);
  await auditLogger.log(
    {
      schoolId,
      actorId: user._id,
      actorRoleAtTime: resolved.primaryRole,
      action: isNewUser ? `auth.${profile.provider}.register` : `auth.${profile.provider}.login`,
      resource: "user",
      resourceId: user._id,
      after: { provider: profile.provider },
    },
    meta,
  );

  return {
    user: {
      id: user._id.toString(),
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      role: resolved.primaryRole,
      schoolId: schoolId ? schoolId.toString() : null,
      permissions: Array.from(resolved.permissions),
      emailVerifiedAt: user.emailVerifiedAt,
      avatarUrl: user.avatarUrl ?? null,
      isNewUser,
    },
    tokens: { accessToken, refreshToken: refresh.token },
  };
}

export async function verifyEmailCode(
  email: string,
  code: string,
  meta: RequestMeta,
): Promise<void> {
  const user = await User.findOne({ email: email.toLowerCase() });
  if (!user || user.emailVerifiedAt) {
    if (user?.emailVerifiedAt) return;
    throw new AppError("VALIDATION_ERROR", "Kode tidak valid atau kedaluwarsa.", 400);
  }
  const records = await SingleUseToken.find({
    userId: user._id,
    purpose: "email_verification",
    consumedAt: null,
  });
  const codeHash = hashSingleUseToken(code);
  const match = records.find((record) => {
    if (record.expiresAt < new Date()) return false;
    const stored = record.payload as { codeHash?: string };
    return stored.codeHash === codeHash;
  });
  if (!match) throw new AppError("VALIDATION_ERROR", "Kode tidak valid atau kedaluwarsa.", 400);

  await User.updateOne({ _id: user._id }, { $set: { emailVerifiedAt: new Date() } });
  await SingleUseToken.updateMany(
    { userId: user._id, purpose: "email_verification", consumedAt: null },
    { $set: { consumedAt: new Date() } },
  );
  await markIdentityVerified(user._id.toString());
  await auditLogger.log(
    {
      schoolId: null,
      actorId: user._id,
      actorRoleAtTime: "",
      action: "auth.email.verified",
      resource: "user",
      resourceId: user._id,
    },
    meta,
  );
}

export function splitFullName(
  fullName: string | null,
  email: string,
): { firstName: string; lastName: string } {
  if (fullName && fullName.trim().length > 0) {
    const parts = fullName.trim().split(/\s+/);
    const first = parts[0]!;
    const rest = parts.slice(1).join(" ");
    // `required: true` di Mongoose untuk String meloloskan string kosong, tetapi
    // UI menampilkan "" sebagai inisial yang canggung. Gunakan nama depan saat
    // pengguna hanya memberikan satu kata (mis. "Madonna").
    return { firstName: first, lastName: rest.length > 0 ? rest : first };
  }
  const local = email.split("@")[0] ?? "User";
  return { firstName: local, lastName: local };
}
