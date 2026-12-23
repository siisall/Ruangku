// SATU-SATUNYA cara yang diizinkan untuk membaca atau menulis koleksi
// yang tercakup dalam tenant.
// Mongoose 9 menghapus alias `FilterQuery` / `RootFilterQuery` dan
// menggantinya dengan `QueryFilter`. `UpdateQuery` masih diekspor.

import type { Model, QueryFilter, UpdateQuery } from "mongoose";
import type { TenantContext } from "../types/context.js";

export interface TenantScopeDoc {
  schoolId?: unknown;
  deletedAt?: Date | null;
  createdBy?: unknown;
  updatedBy?: unknown;
}

export function withTenant<TDoc extends TenantScopeDoc>(model: Model<TDoc>, ctx: TenantContext) {
  if (!ctx.schoolId) {
    throw new Error("withTenant called without schoolId - use withSuperAdmin for platform routes");
  }
  const scope = { schoolId: ctx.schoolId } as QueryFilter<TDoc>;

  return {
    find(filter: QueryFilter<TDoc> = {}) {
      return model.find({ ...filter, ...scope });
    },
    findOne(filter: QueryFilter<TDoc> = {}) {
      return model.findOne({ ...filter, ...scope });
    },
    findById(id: string) {
      return model.findOne({ _id: id, ...scope } as QueryFilter<TDoc>);
    },
    countDocuments(filter: QueryFilter<TDoc> = {}) {
      return model.countDocuments({ ...filter, ...scope });
    },
    create(doc: Partial<TDoc>) {
      return model.create({
        ...doc,
        schoolId: ctx.schoolId,
        createdBy: ctx.userId,
        updatedBy: ctx.userId,
      } as Partial<TDoc>);
    },
    updateOne(filter: QueryFilter<TDoc>, update: UpdateQuery<TDoc>) {
      return model.updateOne(
        { ...filter, ...scope },
        { ...update, $set: { ...(update.$set ?? {}), updatedBy: ctx.userId } },
      );
    },
    updateMany(filter: QueryFilter<TDoc>, update: UpdateQuery<TDoc>) {
      return model.updateMany(
        { ...filter, ...scope },
        { ...update, $set: { ...(update.$set ?? {}), updatedBy: ctx.userId } },
      );
    },
    softDelete(filter: QueryFilter<TDoc>) {
      return model.updateOne(
        { ...filter, ...scope },
        { $set: { deletedAt: new Date(), updatedBy: ctx.userId } },
      );
    },
  };
}

// Versi super-admin meneruskan query tanpa filter tenant dan menambahkan hard delete;
// hanya boleh dipakai pada route level platform.
export function withSuperAdmin<TDoc>(model: Model<TDoc>) {
  return {
    find: (filter: QueryFilter<TDoc> = {}) => model.find(filter),
    findOne: (filter: QueryFilter<TDoc> = {}) => model.findOne(filter),
    findById: (id: string) => model.findById(id),
    countDocuments: (filter: QueryFilter<TDoc> = {}) => model.countDocuments(filter),
    create: (doc: Partial<TDoc>) => model.create(doc),
    updateOne: (filter: QueryFilter<TDoc>, update: UpdateQuery<TDoc>) =>
      model.updateOne(filter, update),
    updateMany: (filter: QueryFilter<TDoc>, update: UpdateQuery<TDoc>) =>
      model.updateMany(filter, update),
    deleteOne: (filter: QueryFilter<TDoc>) => model.deleteOne(filter),
  };
}
