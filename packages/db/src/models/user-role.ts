import { Schema, model, type Model, type Types } from "mongoose";

export interface UserRoleDoc {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  roleId: Types.ObjectId;
  schoolId: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const UserRoleSchema = new Schema<UserRoleDoc>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    roleId: { type: Schema.Types.ObjectId, ref: "Role", required: true, index: true },
    schoolId: { type: Schema.Types.ObjectId, ref: "School", default: null, index: true },
  },
  { timestamps: true, versionKey: false },
);

// Seorang user hanya bisa memegang role tertentu satu kali per sekolah (atau satu kali sebagai role platform).
UserRoleSchema.index({ userId: 1, roleId: 1, schoolId: 1 }, { unique: true });

// Sinkronisasi otomatis cache User.roleKeys yang didenormalisasi setiap kali keanggotaan
// dibuat atau dihapus. Ini menjaga semua call site yang ada (register, googleSignIn,
// approve, grant/revoke, CLI jobs) tetap berjalan tanpa harus ingat memanggil
// syncUserRoleKeys. Proses baca pun bisa langsung memercayai User.roleKeys.
//
// Import dilakukan secara lazy di dalam hook untuk menghindari circular import saat
// module dimuat (User meng-import Role secara tidak langsung; file ini juga di-import keduanya).
async function rebuildRoleKeysFor(userId: Types.ObjectId): Promise<void> {
  const [{ User }, { Role }] = await Promise.all([import("./user.js"), import("./role.js")]);
  const memberships = await UserRole.find({ userId });
  if (memberships.length === 0) {
    await User.updateOne({ _id: userId }, { $set: { roleKeys: [] } });
    return;
  }
  const roleIds = memberships.map((m) => m.roleId);
  const roles = await Role.find({ _id: { $in: roleIds } }).select("key");
  const keyById = new Map(roles.map((r) => [r._id.toString(), r.key]));
  const roleKeys = memberships
    .map((m) => ({
      key: keyById.get(m.roleId.toString()) ?? "",
      schoolId: m.schoolId,
    }))
    .filter((r) => r.key.length > 0);
  await User.updateOne({ _id: userId }, { $set: { roleKeys } });
}

UserRoleSchema.post("save", async function (doc) {
  await rebuildRoleKeysFor(doc.userId);
});

UserRoleSchema.post("deleteOne", { document: false, query: true }, async function () {
  const filter = this.getFilter() as { userId?: Types.ObjectId };
  if (filter.userId) await rebuildRoleKeysFor(filter.userId);
});

UserRoleSchema.post("deleteMany", { document: false, query: true }, async function () {
  // Hapus massal (jarang — dipakai di admin-transfer). Sinkronkan ulang user yang barisnya
  // cocok. Trade-off: satu fetch tambahan, tapi kebenaran data > hemat satu query.
  const filter = this.getFilter() as { userId?: Types.ObjectId };
  if (filter.userId) await rebuildRoleKeysFor(filter.userId);
});

UserRoleSchema.post("updateOne", { document: false, query: true }, async function () {
  const filter = this.getFilter() as { userId?: Types.ObjectId };
  if (filter.userId) await rebuildRoleKeysFor(filter.userId);
});

export const UserRole: Model<UserRoleDoc> = model<UserRoleDoc>("UserRole", UserRoleSchema);
