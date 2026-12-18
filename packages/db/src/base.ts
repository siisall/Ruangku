import { Schema, type Types } from "mongoose";

// Field dasar bersama untuk setiap dokumen Ruangku.
// `schoolId` ditambahkan secara eksplisit pada model berbasis tenant — bukan di sini —
// agar koleksi level platform (users, audit_logs) bisa melewatinya.

export interface BaseDoc {
  _id: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
  createdBy: Types.ObjectId | null;
  updatedBy: Types.ObjectId | null;
  deletedAt: Date | null;
}

export function baseSchemaFields() {
  return {
    createdBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    updatedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    deletedAt: { type: Date, default: null, index: true },
  } as const;
}

// Filter soft-delete: query default menyembunyikan dokumen dengan `deletedAt != null`.
// Pre-middleware Mongoose 9 tidak lagi memakai callback `next` — fungsi cukup
// return; lempar error untuk membatalkan.
export function applySoftDelete<TSchema extends Schema>(schema: TSchema): void {
  const hooks = ["find", "findOne", "countDocuments", "updateOne", "updateMany"] as const;
  for (const hook of hooks) {
    schema.pre(hook, function () {
      const query = this as { getFilter: () => Record<string, unknown> };
      const filter = query.getFilter();
      if (!("deletedAt" in filter) && !("_includeDeleted" in filter)) {
        Object.assign(filter, { deletedAt: null });
      } else if ("_includeDeleted" in filter) {
        delete (filter as Record<string, unknown>)._includeDeleted;
      }
    });
  }
}
