// Pencatat audit. Hanya bisa ditambah (append-only). Setiap layanan yang melakukan
// mutasi berjalan melalui repositori yang memanggil ini. Pembacaan sensitif memanggil `logRead` secara eksplisit.

import type { Types } from "mongoose";
import { AuditLog } from "@ruangku/db";
import type { TenantContext } from "../types/context.js";
import { logger } from "../utils/logger.js";

const REDACT_KEYS = new Set([
  "password",
  "passwordHash",
  "token",
  "tokenHash",
  "refreshToken",
  "secret",
  "apiKey",
  "csrfToken",
  // Blob PII terenkripsi — jangan pernah mencatat ciphertext-nya sekalipun.
  "phone",
  "dateOfBirth",
  "address",
]);

function isObjectId(value: object): value is { toHexString(): string } {
  return (
    (value as { _bsontype?: unknown })._bsontype === "ObjectId" &&
    typeof (value as { toHexString?: unknown }).toHexString === "function"
  );
}

// Snapshot disimpan sebagai data polos mirip JSON: ObjectId menjadi string hex-nya
// dan Date menjadi string ISO. Menelusuri propertinya sendiri justru akan
// menyimpan ObjectId sebagai {"i0":...,"i3":...} dan Date sebagai {} (tampilan log audit
// menunjukkan persis hal itu). Dokumen Mongoose diratakan dengan toObject().
function redact(value: unknown): unknown {
  if (value === null || typeof value !== "object") return value;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.toISOString();
  if (isObjectId(value)) return value.toHexString();
  if (value instanceof Uint8Array) return "[binary]";
  if (Array.isArray(value)) return value.map(redact);
  const toObject = (value as { toObject?: unknown }).toObject;
  if (typeof toObject === "function") return redact(toObject.call(value));
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    out[k] = REDACT_KEYS.has(k) ? "[REDACTED]" : redact(v);
  }
  return out;
}

export interface AuditEntry {
  schoolId: Types.ObjectId | null;
  actorId: Types.ObjectId | null;
  actorRoleAtTime: string;
  action: string;
  resource: string;
  resourceId: Types.ObjectId | null;
  before?: unknown;
  after?: unknown;
  metadata?: Record<string, unknown>;
}

export const auditLogger = {
  async log(
    entry: AuditEntry,
    ctx?: Pick<TenantContext, "ip" | "userAgent" | "requestId">,
  ): Promise<void> {
    try {
      const md = entry.metadata ?? {};
      const asStr = (v: unknown): string | null => (typeof v === "string" ? v : null);
      await AuditLog.create({
        schoolId: entry.schoolId,
        actorId: entry.actorId,
        actorRoleAtTime: entry.actorRoleAtTime,
        action: entry.action,
        resource: entry.resource,
        resourceId: entry.resourceId,
        before: entry.before === undefined ? null : redact(entry.before),
        after: entry.after === undefined ? null : redact(entry.after),
        metadata: {
          ...md,
          ip: ctx?.ip ?? asStr(md.ip) ?? null,
          userAgent: ctx?.userAgent ?? asStr(md.userAgent) ?? null,
          requestId: ctx?.requestId ?? asStr(md.requestId) ?? null,
        },
      });
    } catch (err) {
      logger.error({ err, entry }, "audit log write failed");
    }
  },

  async logRead(
    entry: Omit<AuditEntry, "before" | "after"> & { fields?: string[] },
    ctx?: Pick<TenantContext, "ip" | "userAgent" | "requestId">,
  ): Promise<void> {
    await this.log(
      {
        ...entry,
        before: null,
        after: { read: true, fields: entry.fields ?? [] },
      },
      ctx,
    );
  },
};
