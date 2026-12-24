// Backfill satu kali untuk cache terdenormalisasi User.roleKeys.
//
//   pnpm --filter @ruangku/api run sync-role-keys
//
// Penulisan baru sudah disinkronkan otomatis oleh post-hook Mongoose di UserRole.
// Script ini untuk backfill satu kali bagi user lama yang dokumennya dibuat sebelum
// field roleKeys ada. Aman dijalankan kapan saja — hanya menulis ulang cache.

import "../load-env.js"; // harus tetap paling atas: memuat file env sebelum module lain membacanya

import { loadServerEnv } from "@ruangku/config/server";
import { connectDb, disconnectDb } from "@ruangku/db";
import { syncRoleKeysForAll } from "../services/rbac/sync-role-keys.js";
import { logger } from "../utils/logger.js";

async function main(): Promise<void> {
  const env = loadServerEnv();
  await connectDb(env.MONGODB_URI);
  const { updated } = await syncRoleKeysForAll();
  logger.info({ updated }, "roleKeys backfill complete");
  await disconnectDb();
}

main().catch((err: unknown) => {
  logger.fatal({ err: err instanceof Error ? err.message : err }, "sync-role-keys failed");
  process.exit(1);
});
