import { describe, it, expect } from "vitest";
import request from "supertest";
import { Types } from "mongoose";
import { bootIntegrationSuite, startTestEnv } from "../../../test/setup.js";
import { makeActiveSchool, makeSuperAdmin } from "../../../test/factories.js";
import { School, AuditLog } from "@ruangku/db";

bootIntegrationSuite();

async function app() {
  return (await startTestEnv()).app;
}

describe("alur pendaftaran sekolah → persetujuan super admin", () => {
  it("membuat sekolah pending + admin user, lalu menyetujuinya", async () => {
    const { user: superAdmin, password: superPw } = await makeSuperAdmin("super@ruangku.test");

    const signup = await request(await app())
      .post("/api/v1/schools/signup")
      .send({
        institutionName: "Beta Institute",
        institutionType: "school",
        address: "1 Beta Lane",
        contactEmail: "info@beta.test",
        contactPhone: "+1 555 0200",
        expectedStudentCount: 250,
        admin: {
          firstName: "Bob",
          lastName: "Admin",
          email: "bob@beta.test",
          password: "Secret123!",
        },
      });
    expect(signup.status).toBe(202);
    expect(signup.body.data.school.status).toBe("pending_approval");

    const pendingSchool = await School.findOne({ contactEmail: "info@beta.test" });
    expect(pendingSchool).not.toBeNull();

    const agent = request.agent(await app());
    await agent.post("/api/v1/auth/login").send({ email: superAdmin.email, password: superPw });
    const csrf = await agent.get("/api/v1/auth/csrf");
    const csrfToken = csrf.body.data.csrfToken;

    const approve = await agent
      .post(`/api/v1/platform/schools/${pendingSchool!._id.toString()}/approve`)
      .set("x-csrf-token", csrfToken)
      .send({});
    expect(approve.status).toBe(200);
    expect(approve.body.data.status).toBe("active");

    // Admin sekolah sekarang harus bisa login.
    const adminLogin = await request(await app())
      .post("/api/v1/auth/login")
      .send({ email: "bob@beta.test", password: "Secret123!" });
    expect(adminLogin.status).toBe(200);
    expect(adminLogin.body.data.role).toBe("school_admin");

    // Audit log mencatat persetujuan.
    const audits = await AuditLog.find({ action: "school.approve" });
    expect(audits.length).toBe(1);
  });

  it("menolak dengan alasan dan mengunci akun admin", async () => {
    const { user: superAdmin, password: superPw } = await makeSuperAdmin("super@ruangku.test");
    await request(await app())
      .post("/api/v1/schools/signup")
      .send({
        institutionName: "Gamma Coaching",
        institutionType: "coaching",
        address: "Nowhere",
        contactEmail: "info@gamma.test",
        contactPhone: "+1 555 0300",
        expectedStudentCount: 0,
        admin: { firstName: "G", lastName: "A", email: "g@gamma.test", password: "Secret123!" },
      });
    const pending = await School.findOne({ contactEmail: "info@gamma.test" });

    const agent = request.agent(await app());
    await agent.post("/api/v1/auth/login").send({ email: superAdmin.email, password: superPw });
    const csrf = await agent.get("/api/v1/auth/csrf");
    const csrfToken = csrf.body.data.csrfToken;
    const res = await agent
      .post(`/api/v1/platform/schools/${pending!._id.toString()}/reject`)
      .set("x-csrf-token", csrfToken)
      .send({ reason: "Incomplete information." });
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe("rejected");

    // Admin yang ditolak tidak bisa login.
    const login = await request(await app())
      .post("/api/v1/auth/login")
      .send({ email: "g@gamma.test", password: "Secret123!" });
    expect(login.status).toBeGreaterThanOrEqual(400);
  });
});

describe("isolasi tenant", () => {
  it("school_admin dari sekolah A tidak bisa melihat daftar sekolah pending (rute super admin)", async () => {
    const { admin, adminPassword } = await makeActiveSchool({
      name: "Alpha Academy",
      adminEmail: "alice@alpha.test",
    });
    const agent = request.agent(await app());
    await agent.post("/api/v1/auth/login").send({ email: admin.email, password: adminPassword });
    const csrf = await agent.get("/api/v1/auth/csrf");
    const res = await agent
      .get("/api/v1/platform/schools/pending")
      .set("x-csrf-token", csrf.body.data.csrfToken);
    expect(res.status).toBe(403);
  });

  it("menyetujui sekolah yang tidak ada mengembalikan 404 (tanpa membocorkan info)", async () => {
    const { user: superAdmin, password: superPw } = await makeSuperAdmin("super@ruangku.test");
    const agent = request.agent(await app());
    await agent.post("/api/v1/auth/login").send({ email: superAdmin.email, password: superPw });
    const csrf = await agent.get("/api/v1/auth/csrf");
    const res = await agent
      .post(`/api/v1/platform/schools/${new Types.ObjectId().toString()}/approve`)
      .set("x-csrf-token", csrf.body.data.csrfToken)
      .send({});
    expect(res.status).toBe(404);
  });
});

describe("endpoint dasbor super admin", () => {
  it("GET /platform/stats mengembalikan jumlah + pendaftaran terbaru", async () => {
    const { user: superAdmin, password: superPw } = await makeSuperAdmin("super@ruangku.test");
    await makeActiveSchool({ name: "Active Academy", adminEmail: "active@a.test" });
    await School.create({
      name: "Pending Prep",
      type: "school",
      address: "X",
      contactEmail: "p@p.test",
      contactPhone: "+1",
      expectedStudentCount: 50,
      status: "pending_approval",
    });

    const agent = request.agent(await app());
    await agent.post("/api/v1/auth/login").send({ email: superAdmin.email, password: superPw });
    const res = await agent.get("/api/v1/platform/stats");
    expect(res.status).toBe(200);
    expect(res.body.data.counts.total).toBeGreaterThanOrEqual(2);
    expect(res.body.data.counts.active).toBeGreaterThanOrEqual(1);
    expect(res.body.data.counts.pending).toBeGreaterThanOrEqual(1);
    expect(Array.isArray(res.body.data.recentSignups)).toBe(true);
  });

  it("GET /platform/schools/:id mengembalikan sekolah + pemilik + aktivitas", async () => {
    const { user: superAdmin, password: superPw } = await makeSuperAdmin("super@ruangku.test");
    const { school } = await makeActiveSchool({
      name: "Detail Academy",
      adminEmail: "detail@d.test",
    });

    const agent = request.agent(await app());
    await agent.post("/api/v1/auth/login").send({ email: superAdmin.email, password: superPw });
    const res = await agent.get(`/api/v1/platform/schools/${school._id.toString()}`);
    expect(res.status).toBe(200);
    expect(res.body.data.school.name).toBe("Detail Academy");
    expect(res.body.data.owner?.email).toBe("detail@d.test");
    expect(typeof res.body.data.memberCount).toBe("number");
    expect(Array.isArray(res.body.data.recentActivity)).toBe(true);
  });

  it("GET /platform/schools/:id mengembalikan 404 untuk id yang tidak dikenal", async () => {
    const { user: superAdmin, password: superPw } = await makeSuperAdmin("super@ruangku.test");
    const agent = request.agent(await app());
    await agent.post("/api/v1/auth/login").send({ email: superAdmin.email, password: superPw });
    const res = await agent.get(`/api/v1/platform/schools/${new Types.ObjectId().toString()}`);
    expect(res.status).toBe(404);
  });

  it("GET /platform/schools/:id menolak pengguna non-super-admin", async () => {
    const { admin, adminPassword } = await makeActiveSchool({
      name: "Other School",
      adminEmail: "other@o.test",
    });
    const agent = request.agent(await app());
    await agent.post("/api/v1/auth/login").send({ email: admin.email, password: adminPassword });
    const res = await agent.get(`/api/v1/platform/schools/${new Types.ObjectId().toString()}`);
    expect(res.status).toBe(403);
  });
});
