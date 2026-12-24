import "./load-env.js"; // harus tetap paling atas: memuat file env sebelum module lain membacanya

import { loadServerEnv } from "@ruangku/config/server";
import { connectDb } from "@ruangku/db";
import { buildApp } from "./app.js";
import { logger } from "./utils/logger.js";
import { ensureIndexesOnBoot } from "./services/db-indexes.js";
import {
  seedPermissions,
  seedSuperAdminRole,
  seedUserRole,
  syncExistingTenantRoles,
} from "./services/rbac/seed.js";

async function main(): Promise<void> {
  const env = loadServerEnv();
  await connectDb(env.MONGODB_URI);
  logger.info({ uri: redactUri(env.MONGODB_URI) }, "mongodb connected");

  // Idempoten: ringan dijalankan tiap boot; memastikan permission baru langsung aktif.
  await seedPermissions();
  await Promise.all([seedSuperAdminRole(), seedUserRole()]);

  const app = buildApp(env);
  const server = app.listen(env.API_PORT, () => {
    logger.info({ port: env.API_PORT, env: env.NODE_ENV }, "Ruangku API listening");
  });
  server.on("error", (err: NodeJS.ErrnoException) => {
    if (err.code === "EADDRINUSE") {
      logger.fatal(
        `Port ${env.API_PORT} is already in use — another API (or \`pnpm dev\`) is still running. Stop it, or find it with: lsof -nP -iTCP:${env.API_PORT} -sTCP:LISTEN`,
      );
    } else {
      logger.fatal({ err }, "API server error");
    }
    process.exit(1);
  });

  // Hanya production (autoIndex dimatikan di sana): pastikan setiap index sudah ada.
  // Idempoten dan non-blocking; hanya mencatat log, tidak pernah menghentikan API.
  void ensureIndexesOnBoot(env);

  // Sinkronkan permission default ke sekolah yang sudah ada secara non-blocking.
  void syncExistingTenantRoles()
    .then(({ schools }) => {
      logger.info({ schools }, "existing tenant roles synced");
    })
    .catch((err: unknown) => {
      logger.error({ err }, "failed to sync existing tenant roles");
    });

  const shutdown = (signal: NodeJS.Signals): void => {
    logger.info({ signal }, "shutting down");
    server.close((err) => {
      if (err) {
        logger.error({ err }, "error during shutdown");
        process.exit(1);
      }
      process.exit(0);
    });
  };

  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);
}

main().catch((err: unknown) => {
  logger.fatal({ err }, "failed to start");
  process.exit(1);
});

function redactUri(uri: string): string {
  return uri.replace(/:\/\/([^:@]+):([^@]+)@/u, "://$1:***@");
}
