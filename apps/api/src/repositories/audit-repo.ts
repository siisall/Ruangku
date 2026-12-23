// Kueri sisi baca pada log audit yang hanya bisa ditambah (append-only).
// Penulisan selalu melalui services/audit.service.ts agar jaminan
// append-only tetap terjaga.

import { AuditLog } from "@ruangku/db";
import type { Types } from "mongoose";

export const auditRepo = {
  listForTenant(schoolId: Types.ObjectId, opts: { limit?: number; cursor?: string } = {}) {
    const query: Record<string, unknown> = { schoolId };
    if (opts.cursor) query._id = { $lt: opts.cursor };
    return AuditLog.find(query)
      .sort({ createdAt: -1 })
      .limit(opts.limit ?? 50);
  },

  listAll(opts: { limit?: number; cursor?: string } = {}) {
    const query: Record<string, unknown> = {};
    if (opts.cursor) query._id = { $lt: opts.cursor };
    return AuditLog.find(query)
      .sort({ createdAt: -1 })
      .limit(opts.limit ?? 50);
  },
};
