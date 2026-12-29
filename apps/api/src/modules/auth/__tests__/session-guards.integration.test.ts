// Regression test untuk siapa yang boleh memegang sesi: sekolah yang ditangguhkan,
// penghitung lockout, kirim ulang verifikasi saat belum login, dan provider reset kata sandi.

import { describe, it, expect, vi } from "vitest";
import request from "supertest";
import { Role, School, SingleUseToken, User, UserRole } from "@ruangku/db";
import { bootIntegrationSuite, startTestEnv } from "../../../test/setup.js";
import { makeActiveSchool, makeMember, makeSuperAdmin } from "../../../test/factories.js";
import { hashPassword } from "../../../utils/argon.js";
import { generateSingleUseToken } from "../../../utils/jwt.js";
import { isCsrfExempt } from "../../../middleware/auth.js";
import { logger } from "../../../utils/logger.js";

bootIntegrationSuite();

async function app() {
  return (await startTestEnv()).app;
}

async function signIn(email: string, password: string) {
  const agent = request.agent(await app());
  const login = await agent.post("/api/v1/auth/login").send({ email, password });
  const csrf = await agent.get("/api/v1/auth/csrf");
  return { agent, login, csrf: csrf.body.data.csrfToken as string };
}

async function suspend(schoolId: string) {
  const { user, password } = await makeSuperAdmin();
  const sa = await signIn(user.email, password);
  const res = await sa.agent
    .post(`/api/v1/platform/schools/${schoolId}/suspend`)
    .set("x-csrf-token", sa.csrf)
    .send({ reason: "Langganan kedaluwarsa" });
  expect(res.status).toBe(200);
  return sa;
}

describe("suspended schools", () => {
  it("menolak login untuk setiap anggota dengan INACTIVE_ACCOUNT beserta alasannya", async () => {
    const a = await makeActiveSchool({ name: "Alpha", adminEmail: "admin@alpha.test" });
    const teacher = await makeMember({
      schoolId: a.school._id,
      role: "teacher",
      email: "t@alpha.test",
    });
    await suspend(a.school._id.toString());

    for (const [email, password] of [
      [a.admin.email, a.adminPassword],
      [teacher.user.email, teacher.password],
    ] as const) {
      const res = await request(await app())
        .post("/api/v1/auth/login")
        .send({ email, password });
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe("INACTIVE_ACCOUNT");
      expect(res.body.error.message).toMatch(/suspended/u);
    }
  });

  it("mengakhiri sesi aktif di route tenant dan refresh, tetapi tetap mengizinkan logout", async () => {
    const a = await makeActiveSchool({ name: "Alpha", adminEmail: "admin@alpha.test" });
    const admin = await signIn(a.admin.email, a.adminPassword);
    expect((await admin.agent.get("/api/v1/students")).status).toBe(200);

    await suspend(a.school._id.toString());

    const students = await admin.agent.get("/api/v1/students");
    expect(students.status).toBe(401);
    expect(students.body.error.code).toBe("INACTIVE_ACCOUNT");
    expect((await admin.agent.get("/api/v1/auth/me")).status).toBe(401);

    const refreshed = await admin.agent.post("/api/v1/auth/refresh");
    expect(refreshed.status).toBe(401);
    expect(refreshed.body.error.code).toBe("INACTIVE_ACCOUNT");

    const out = await admin.agent.post("/api/v1/auth/logout").set("x-csrf-token", admin.csrf);
    expect(out.status).toBe(200);
  });

  it("terbuka kembali saat diaktifkan ulang", async () => {
    const a = await makeActiveSchool({ name: "Alpha", adminEmail: "admin@alpha.test" });
    const sa = await suspend(a.school._id.toString());
    const back = await sa.agent
      .post(`/api/v1/platform/schools/${a.school._id.toString()}/reactivate`)
      .set("x-csrf-token", sa.csrf)
      .send({});
    expect(back.status).toBe(200);
    const admin = await signIn(a.admin.email, a.adminPassword);
    expect(admin.login.status).toBe(200);
  });

  it("membuka sesi di sekolah lain yang masih aktif", async () => {
    const a = await makeActiveSchool({ name: "Alpha", adminEmail: "admin@alpha.test" });
    const b = await makeActiveSchool({ name: "Beta", adminEmail: "admin@beta.test" });
    // Admin Alpha juga mengajar di Beta.
    const teacherRole = await Role.findOne({ key: "teacher", schoolId: b.school._id });
    await UserRole.create({
      userId: a.admin._id,
      roleId: teacherRole!._id,
      schoolId: b.school._id,
    });
    await suspend(a.school._id.toString());

    const res = await request(await app())
      .post("/api/v1/auth/login")
      .send({ email: a.admin.email, password: a.adminPassword });
    expect(res.status).toBe(200);
    expect(res.body.data.schoolId).toBe(b.school._id.toString());
    expect(res.body.data.role).toBe("teacher");
  });

  it("tidak memengaruhi super admin dan akun pengunjung", async () => {
    const a = await makeActiveSchool({ name: "Alpha", adminEmail: "admin@alpha.test" });
    await School.updateOne({ _id: a.school._id }, { $set: { status: "suspended" } });

    // Super admin yang juga punya role di sekolah yang ditangguhkan kembali
    // ke konteks platform.
    const { user, password } = await makeSuperAdmin("owner@ruangku.test");
    const adminRole = await Role.findOne({ key: "principal", schoolId: a.school._id });
    await UserRole.create({ userId: user._id, roleId: adminRole!._id, schoolId: a.school._id });
    const sa = await signIn(user.email, password);
    expect(sa.login.status).toBe(200);
    expect(sa.login.body.data.role).toBe("super_admin");
    expect(sa.login.body.data.schoolId).toBeNull();
    expect((await sa.agent.get("/api/v1/platform/schools")).status).toBe(200);

    // Pengunjung (sudah terdaftar, tanpa sekolah) tetap bisa login seperti biasa.
    const userRole = await Role.findOne({ key: "user", schoolId: null });
    const visitor = await User.create({
      email: "visitor@example.test",
      passwordHash: await hashPassword("Secret123!"),
      firstName: "Vi",
      lastName: "Sitor",
      isActive: true,
      isPlatformUser: false,
      emailVerifiedAt: new Date(),
    });
    await UserRole.create({ userId: visitor._id, roleId: userRole!._id, schoolId: null });
    const v = await signIn("visitor@example.test", "Secret123!");
    expect(v.login.status).toBe(200);
    expect((await v.agent.get("/api/v1/auth/me")).status).toBe(200);
  });
});

describe("login lockout", () => {
  it("memulai hitungan baru setelah kunci sebelumnya kedaluwarsa", async () => {
    const a = await makeActiveSchool({ name: "Alpha", adminEmail: "admin@alpha.test" });
    // Kondisi sisa lockout: batas tercapai, masa kunci sudah lewat.
    await User.updateOne(
      { _id: a.admin._id },
      { $set: { failedLoginAttempts: 5, lockedUntil: new Date(Date.now() - 60_000) } },
    );

    const wrong = await request(await app())
      .post("/api/v1/auth/login")
      .send({ email: a.admin.email, password: "Wrong-pass1" });
    expect(wrong.status).toBe(401);
    expect(wrong.body.error.message).toBe("Email atau kata sandi tidak valid.");

    const after = await User.findById(a.admin._id);
    expect(after!.failedLoginAttempts).toBe(1);
    expect(after!.lockedUntil).toBeNull();

    const right = await request(await app())
      .post("/api/v1/auth/login")
      .send({ email: a.admin.email, password: a.adminPassword });
    expect(right.status).toBe(200);
  });

  it("tetap mengunci setelah batas percobaan tercapai dalam satu jendela kunci", async () => {
    const a = await makeActiveSchool({ name: "Alpha", adminEmail: "admin@alpha.test" });
    await User.updateOne({ _id: a.admin._id }, { $set: { failedLoginAttempts: 4 } });
    await request(await app())
      .post("/api/v1/auth/login")
      .send({ email: a.admin.email, password: "Wrong-pass1" });
    const locked = await User.findById(a.admin._id);
    expect(locked!.lockedUntil!.getTime()).toBeGreaterThan(Date.now());
    const blocked = await request(await app())
      .post("/api/v1/auth/login")
      .send({ email: a.admin.email, password: a.adminPassword });
    expect(blocked.status).toBe(401);
    expect(blocked.body.error.message).toMatch(/dikunci/u);
  });
});

describe("verification email resend", () => {
  async function unverified(email: string) {
    return User.create({
      email,
      passwordHash: await hashPassword("Secret123!"),
      firstName: "Una",
      lastName: "Verified",
      isActive: true,
      isPlatformUser: false,
      emailVerifiedAt: null,
    });
  }

  it("mengizinkan pengguna belum login dan belum terverifikasi meminta email baru", async () => {
    const user = await unverified("una@example.test");
    const login = await request(await app())
      .post("/api/v1/auth/login")
      .send({ email: user.email, password: "Secret123!" });
    expect(login.body.error.code).toBe("EMAIL_NOT_VERIFIED");

    const res = await request(await app())
      .post("/api/v1/auth/verify-email/resend")
      .send({ email: "UNA@example.test" });
    expect(res.status).toBe(202);
    expect(
      await SingleUseToken.countDocuments({ userId: user._id, purpose: "email_verification" }),
    ).toBe(1);

    // Permintaan kedua dalam masa cooldown tidak mengirim email lagi, balasan tetap sama.
    const again = await request(await app())
      .post("/api/v1/auth/verify-email/resend")
      .send({ email: user.email });
    expect(again.status).toBe(202);
    expect(
      await SingleUseToken.countDocuments({ userId: user._id, purpose: "email_verification" }),
    ).toBe(1);
  });

  it("memberi jawaban sama untuk email tak dikenal (anti enumerasi akun)", async () => {
    const res = await request(await app())
      .post("/api/v1/auth/verify-email/resend")
      .send({ email: "nobody@example.test" });
    expect(res.status).toBe(202);
    expect(res.body).toEqual({ success: true, data: { ok: true } });
  });

  it("memerlukan email saat belum login", async () => {
    const res = await request(await app())
      .post("/api/v1/auth/verify-email/resend")
      .send({});
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });
});

describe("password reset", () => {
  it("menambahkan login kata sandi ke akun OAuth-only", async () => {
    const user = await User.create({
      email: "g@example.test",
      passwordHash: null,
      authProviders: ["google"],
      googleId: "g-123",
      firstName: "Gee",
      lastName: "User",
      isActive: true,
      isPlatformUser: false,
      emailVerifiedAt: new Date(),
    });
    const { token, hash } = generateSingleUseToken();
    await SingleUseToken.create({
      userId: user._id,
      purpose: "password_reset",
      tokenHash: hash,
      expiresAt: new Date(Date.now() + 3_600_000),
    });
    const res = await request(await app())
      .post("/api/v1/auth/reset-password")
      .send({ token, password: "NewSecret123!" });
    expect(res.status).toBe(200);
    const after = await User.findById(user._id);
    expect(after!.authProviders).toEqual(["google", "password"]);
  });
});

describe("CSRF exemptions", () => {
  it("cocok berdasarkan path lengkap, bukan relatif terhadap router", () => {
    expect(isCsrfExempt({ baseUrl: "/api/v1/auth", path: "/login" })).toBe(true);
    expect(isCsrfExempt({ baseUrl: "/api/v1/auth", path: "/refresh" })).toBe(true);
    expect(isCsrfExempt({ baseUrl: "/api/v1/schools", path: "/signup" })).toBe(true);
    expect(isCsrfExempt({ baseUrl: "/api/v1/auth", path: "/logout" })).toBe(false);
    expect(isCsrfExempt({ baseUrl: "", path: "/login" })).toBe(false);
  });

  it("tidak berlaku untuk webhook Stripe (tidak ada sesi yang dilindungi)", async () => {
    const res = await request(await app())
      .post("/api/v1/stripe/webhook")
      .set("content-type", "application/json")
      .send("{}");
    expect(res.body?.error?.message ?? "").not.toMatch(/CSRF/u);
  });
});

describe("requireAuth diagnostics", () => {
  it("hanya mencatat nama cookie di log, tidak pernah nilainya", async () => {
    const warn = vi.spyOn(logger, "warn");
    try {
      const res = await request(await app())
        .get("/api/v1/auth/me")
        .set("Cookie", "ruangku_refresh=super-secret-refresh; other=hunter2");
      expect(res.status).toBe(401);
      const logged = JSON.stringify(
        warn.mock.calls.filter((call) => call[1] === "[requireAuth] no access cookie"),
      );
      expect(logged).toContain("ruangku_refresh");
      expect(logged).not.toContain("super-secret-refresh");
      expect(logged).not.toContain("hunter2");
    } finally {
      warn.mockRestore();
    }
  });
});
