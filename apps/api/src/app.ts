import express, { type Application } from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import compression from "compression";
import { pinoHttp } from "pino-http";
import { type ServerEnv } from "@ruangku/config/server";

import { logger } from "./utils/logger.js";
import { requestId } from "./middleware/request-id.js";
import { errorHandler } from "./middleware/error-handler.js";
import { notFound } from "./middleware/not-found.js";

import { healthRouter } from "./modules/health/health.routes.js";
import { authRouter } from "./modules/auth/auth.routes.js";
import { schoolsRouter } from "./modules/schools/schools.routes.js";
import { schoolProfileRouter } from "./modules/schools/school-profile.routes.js";
import { platformRouter } from "./modules/platform/platform.routes.js";
import { adminTransferRouter } from "./modules/admin-transfer/admin-transfer.routes.js";
import {
  auditLogsRouter,
  platformAuditLogsRouter,
} from "./modules/audit-logs/audit-logs.routes.js";

export function buildApp(env: ServerEnv): Application {
  const app = express();

  app.disable("x-powered-by");
  app.set("trust proxy", 1);

  app.use(helmet());

  // CORS — cross-origin saat dev (web localhost:3000, api localhost:8000) dan
  // same-origin saat prod (web me-rewrite /api/* ke INTERNAL_API_URL di host yang
  // sama). Header allowed/exposed ditulis eksplisit agar double-submit x-csrf-token
  // dan x-request-id berjalan mulus.
  const allowedOrigins = env.CORS_ORIGIN.split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  app.use(
    cors({
      origin: (origin, callback) => {
        // Request same-origin (tanpa header Origin) dan alat seperti curl diizinkan.
        if (!origin) return callback(null, true);
        if (allowedOrigins.includes(origin)) return callback(null, true);
        return callback(new Error(`CORS: origin ${origin} tidak diizinkan`));
      },
      credentials: true,
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      allowedHeaders: [
        "Accept",
        "Authorization",
        "Content-Type",
        "Origin",
        "X-Requested-With",
        "x-csrf-token",
        "x-request-id",
      ],
      exposedHeaders: ["x-request-id"],
      optionsSuccessStatus: 204,
      maxAge: 86_400,
    }),
  );

  app.use(compression());
  // Stripe memverifikasi raw body. Route ini harus berjalan sebelum express.json.
  app.use(express.json({ limit: "1mb" }));
  app.use(express.urlencoded({ extended: true, limit: "1mb" }));
  app.use(cookieParser());

  app.use(requestId());
  app.use(
    pinoHttp({
      logger,
      customLogLevel: (_req, res, err) => {
        if (err ?? res.statusCode >= 500) return "error";
        if (res.statusCode >= 400) return "warn";
        return "info";
      },
    }),
  );

  app.use("/api/v1/health", healthRouter);
  app.use("/api/v1/auth", authRouter);
  app.use("/api/v1/schools/current", schoolProfileRouter);
  app.use("/api/v1/schools", schoolsRouter);
  app.use("/api/v1/platform/audit-logs", platformAuditLogsRouter);
  app.use("/api/v1/platform", platformRouter);
  app.use("/api/v1/admin-transfer", adminTransferRouter);
  app.use("/api/v1/audit-logs", auditLogsRouter);
  // Fase 2 — fitur akademik & data orang pada tenant.
  // Fase 3 — kehadiran, ujian, nilai, dan catatan.
  // Fase 4 — keuangan.
  // Fase 5 — laporan, notifikasi, audit log, dan dashboard.

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
