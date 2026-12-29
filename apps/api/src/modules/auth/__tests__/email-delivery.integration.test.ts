// Gangguan pengiriman email pada alur auth: forgot-password dan resend saat belum login
// menjawab persis sama seperti untuk alamat tak dikenal (tanpa enumerasi), resend saat
// sudah login memberi tahu kegagalan, transfer admin yang emailnya gagal tidak dimulai,
// dan pemilik sekolah yang menunggu persetujuan diberi tahu alasannya.

import { describe, it, expect, vi, beforeEach } from "vitest";
import request from "supertest";
import { AuditLog, Role, School, SingleUseToken, User, UserRole } from "@ruangku/db";
import { bootIntegrationSuite, startTestEnv } from "../../../test/setup.js";
import { ensureBaseSeed, makeActiveSchool, makeMember } from "../../../test/factories.js";
import { signAccessToken } from "../../../utils/jwt.js";
import { COOKIE_ACCESS } from "../../../utils/cookies.js";
import type * as EmailModule from "../../../services/email/index.js";

vi.mock("../../../services/email/index.js", async (importOriginal) => {
  const actual = await importOriginal<typeof EmailModule>();
  return { ...actual, sendEmail: vi.fn() };
});

import { sendEmail } from "../../../services/email/index.js";

bootIntegrationSuite();

async function app() {
  return (await startTestEnv()).app;
}

beforeEach(() => {
  vi.mocked(sendEmail).mockReset();
  vi.mocked(sendEmail).mockResolvedValue({ id: "test" });
});

describe("forgot password", () => {
  it("menjawab 202 dengan cara yang sama saat email gagal terkirim", async () => {
    const a = await makeActiveSchool({ name: "Alpha", adminEmail: "admin@alpha.test" });
    const unknown = await request(await app())
      .post("/api/v1/auth/forgot-password")
      .send({ email: "nobody@alpha.test" });

    vi.mocked(sendEmail).mockRejectedValue(new Error("provider down"));
    const known = await request(await app())
      .post("/api/v1/auth/forgot-password")
      .send({ email: a.admin.email });

    expect(known.status).toBe(202);
    expect(known.status).toBe(unknown.status);
    expect(known.body.data).toEqual(unknown.body.data);
    const audit = await AuditLog.findOne({ action: "auth.password_reset.request" });
    expect(audit?.metadata).toMatchObject({ email: "failed" });
  });

  it("mencantumkan masa berlaku reset yang dikonfigurasi di email", async () => {
    const a = await makeActiveSchool({ name: "Alpha", adminEmail: "admin@alpha.test" });
    await request(await app())
      .post("/api/v1/auth/forgot-password")
      .send({ email: a.admin.email });
    const msg = vi.mocked(sendEmail).mock.calls[0]?.[0];
    // PASSWORD_RESET_TTL_MIN default-nya 60 menit (1 jam).
    expect(msg?.text).toContain("berlaku selama 1 jam");
  });
});

describe("verification resend", () => {
  async function unverified(email: string) {
    await ensureBaseSeed();
    const user = await User.create({
      email,
      firstName: "Vic",
      lastName: "Visitor",
      isActive: true,
      isPlatformUser: false,
      emailVerifiedAt: null,
    });
    const role = await Role.findOne({ key: "user", schoolId: null });
    await UserRole.create({ userId: user._id, roleId: role!._id, schoolId: null });
    return user;
  }

  it("belum login: tetap menjawab 202 meski email gagal terkirim", async () => {
    await unverified("vic@visitor.test");
    vi.mocked(sendEmail).mockRejectedValue(new Error("provider down"));
    const res = await request(await app())
      .post("/api/v1/auth/verify-email/resend")
      .send({ email: "vic@visitor.test" });
    expect(res.status).toBe(202);
  });

  it("sudah login: memberi tahu email gagal terkirim alih-alih 500 kosong", async () => {
    const user = await unverified("vic@visitor.test");
    vi.mocked(sendEmail).mockRejectedValue(new Error("provider down"));
    const csrfRes = await request(await app()).get("/api/v1/auth/csrf");
    const csrf = csrfRes.body.data.csrfToken as string;
    const setCookie = ([] as string[]).concat(csrfRes.headers["set-cookie"] ?? []);
    const csrfCookie = setCookie.map((c) => c.split(";")[0]!).join("; ");
    const token = await signAccessToken({ sub: user._id.toString(), sid: null, rol: "user" });
    const res = await request(await app())
      .post("/api/v1/auth/verify-email/resend")
      .set("Cookie", `${COOKIE_ACCESS}=${token}; ${csrfCookie}`)
      .set("x-csrf-token", csrf)
      .send({});
    expect(res.status).toBe(503);
    expect(res.body.error.message).toMatch(/Gagal mengirim email verifikasi/u);
    // Email mencantumkan masa berlaku yang dikonfigurasi (EMAIL_VERIFICATION_TTL_HOURS = 72).
    expect(vi.mocked(sendEmail).mock.calls[0]?.[0].text).toContain("Berlaku selama 72 jam");
  });
});

describe("admin transfer", () => {
  async function owner() {
    const a = await makeActiveSchool({ name: "Alpha", adminEmail: "admin@alpha.test" });
    await makeMember({ schoolId: a.school._id, role: "principal", email: "pat@alpha.test" });
    const agent = request.agent(await app());
    await agent
      .post("/api/v1/auth/login")
      .send({ email: a.admin.email, password: a.adminPassword });
    const csrf = (await agent.get("/api/v1/auth/csrf")).body.data.csrfToken as string;
    return { agent, csrf };
  }

  it("tidak dimulai saat email gagal terkirim dan memberi tahu alasannya", async () => {
    const { agent, csrf } = await owner();
    vi.mocked(sendEmail).mockRejectedValue(new Error("provider down"));
    const res = await agent
      .post("/api/v1/admin-transfer/initiate")
      .set("x-csrf-token", csrf)
      .send({ targetEmail: "pat@alpha.test" });
    expect(res.status).toBe(503);
    expect(res.body.error.message).toMatch(/transfer wasn't started/u);
    expect(await SingleUseToken.countDocuments({ purpose: "admin_transfer" })).toBe(0);
    expect(await AuditLog.countDocuments({ action: "admin_transfer.initiate" })).toBe(0);
  });

  it("mencantumkan masa berlaku yang dikonfigurasi saat terkirim", async () => {
    const { agent, csrf } = await owner();
    const res = await agent
      .post("/api/v1/admin-transfer/initiate")
      .set("x-csrf-token", csrf)
      .send({ targetEmail: "pat@alpha.test" });
    expect(res.status).toBeLessThan(300);
    expect(vi.mocked(sendEmail).mock.calls[0]?.[0].text).toContain("berlaku selama 24 jam");
  });
});

describe("pending school owner sign-in", () => {
  const signupBody = {
    institutionName: "Gamma School",
    institutionType: "school",
    address: "Jl. Gamma No. 1",
    contactEmail: "info@gamma.test",
    contactPhone: "+62 812 0000 0300",
    expectedStudentCount: 120,
    admin: { firstName: "Gia", lastName: "Owner", email: "gia@gamma.test", password: "Secret123!" },
  };

  it("menjelaskan bahwa pendaftaran sedang menunggu persetujuan", async () => {
    const signup = await request(await app())
      .post("/api/v1/schools/signup")
      .send(signupBody);
    expect(signup.status).toBe(202);
    const res = await request(await app())
      .post("/api/v1/auth/login")
      .send({ email: "gia@gamma.test", password: "Secret123!" });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("INACTIVE_ACCOUNT");
    expect(res.body.error.message).toBe(
      "Pendaftaran sekolah Anda sedang menunggu persetujuan. Anda akan menerima email setelah disetujui.",
    );
  });

  it("tetap memakai pesan standar untuk akun tidak aktif tanpa sekolah pending", async () => {
    await request(await app())
      .post("/api/v1/schools/signup")
      .send(signupBody);
    await School.updateOne({ contactEmail: "info@gamma.test" }, { $set: { status: "active" } });
    const res = await request(await app())
      .post("/api/v1/auth/login")
      .send({ email: "gia@gamma.test", password: "Secret123!" });
    expect(res.status).toBe(403);
    expect(res.body.error.message).toBe("Akun tidak aktif.");
  });
});
