// Menjalankan Mongo in-memory untuk seluruh proses + aplikasi Express asli untuk integration
// test. Setiap test mendapatkan database bersih (gaya `beforeEach` di jest).

import { MongoMemoryServer } from "mongodb-memory-server";
import { randomBytes } from "node:crypto";
import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach } from "vitest";
import type { Application } from "express";
import { _resetMasterKeyCacheForTests } from "@ruangku/db";
import { _resetEmailTransportForTests } from "../services/email/index.js";
import { _clearSchoolStatusCacheForTests } from "../services/school-status.js";

let mongo: MongoMemoryServer | null = null;
let app: Application | null = null;
let secretsReady = false;

export async function startTestEnv(): Promise<{ app: Application }> {
  process.env.NODE_ENV = "test";
  // Secret dibuat sekali per file test. Test memanggil startTestEnv() lagi
  // di tengah test (untuk mengakses app); ENCRYPTION_MASTER_KEY baru saat itu akan membuat
  // setiap field PII yang sudah tertulis tidak bisa didekripsi.
  if (!secretsReady) {
    process.env.JWT_ACCESS_SECRET = randomBytes(32).toString("hex");
    process.env.JWT_REFRESH_SECRET = randomBytes(32).toString("hex");
    process.env.CSRF_SECRET = randomBytes(32).toString("hex");
    process.env.ENCRYPTION_MASTER_KEY = randomBytes(32).toString("base64");
    _resetMasterKeyCacheForTests();
    secretsReady = true;
  }
  process.env.LOG_LEVEL = "error";
  delete process.env.RESEND_API_KEY;
  delete process.env.SMTP_HOST;
  _resetEmailTransportForTests();

  if (!mongo) {
    mongo = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongo.getUri();
    await mongoose.connect(mongo.getUri());

    // autoIndex di Mongoose 9 bersifat fire-and-forget; rawan race condition di test saat
    // partial-unique index (idempotensi, dll.) harus sudah ada sebelum
    // insert pertama. Sinkronkan setiap model terdaftar di awal.
    const allModels = mongoose.modelNames().map((n) => mongoose.model(n));
    await Promise.all(allModels.map((m) => m.syncIndexes().catch(() => undefined)));
  }

  if (!app) {
    const { buildApp } = await import("../app.js");
    const { loadServerEnv } = await import("@ruangku/config/server");
    app = buildApp(loadServerEnv());
  }

  // Aplikasi mungkin mendaftarkan model tambahan setelah koneksi pertama
  // (mis. lazy import). Sinkronkan ulang index setiap kali model baru muncul.
  const known = mongoose.modelNames();
  await Promise.all(
    known.map((n) =>
      mongoose
        .model(n)
        .syncIndexes()
        .catch(() => undefined),
    ),
  );

  return { app };
}

export async function cleanDb(): Promise<void> {
  _clearSchoolStatusCacheForTests();
  const { collections } = mongoose.connection;
  for (const key of Object.keys(collections)) {
    const col = collections[key];
    if (col) await col.deleteMany({});
  }
}

export async function teardownTestEnv(): Promise<void> {
  await mongoose.disconnect();
  if (mongo) await mongo.stop();
  mongo = null;
  app = null;
  secretsReady = false;
}

// Mengekspor ulang hook vitest yang sudah dikonfigurasi agar file test tetap ringkas.
export function bootIntegrationSuite(): void {
  beforeAll(async () => {
    await startTestEnv();
  });
  beforeEach(async () => {
    await cleanDb();
  });
  afterAll(async () => {
    await teardownTestEnv();
  });
}
