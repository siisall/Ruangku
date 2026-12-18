import { Schema, model, type Model, type Types } from "mongoose";
import { baseSchemaFields, applySoftDelete } from "../base.js";
import { encryptedPathOptions, applyEncryptedUpdates } from "./encrypted-field.js";
import type { EncryptedField } from "../crypto.js";

export type AuthProvider = "password" | "google" | "facebook";

export interface UserDoc {
  _id: Types.ObjectId;
  email: string;
  emailVerifiedAt: Date | null;
  // Opsional: user yang dibuat lewat federated identity (Google) belum punya password
  // sampai mereka mengaturnya secara eksplisit lewat alur reset password.
  passwordHash: string | null;
  // Metode login yang bisa dipakai user ini. Selalu berisi "password" untuk user
  // yang dibuat lewat /auth/register, "google" untuk user yang dibuat lewat /auth/google.
  // Keduanya bisa ada bersamaan saat akun ditautkan.
  authProviders: AuthProvider[];
  googleId: string | null;
  facebookId: string | null;
  firstName: string;
  lastName: string;
  avatarUrl: string | null;
  phone: EncryptedField | null;
  dateOfBirth: EncryptedField | null;
  address: EncryptedField | null;
  isActive: boolean;
  isPlatformUser: boolean;
  failedLoginAttempts: number;
  lockedUntil: Date | null;
  lastLoginAt: Date | null;
  // Snapshot terdenormalisasi dari setiap keanggotaan UserRole milik user ini.
  // Sumber kebenaran ada di koleksi `userroles` — field ini ditulis ulang oleh
  // syncUserRoleKeys() setiap kali grant/revoke/approve agar dokumen user saja
  // sudah bisa menjawab "role apa yang dimiliki user ini" tanpa join.
  // JANGAN PERNAH dibaca untuk keputusan keamanan; pakai resolverUserPermissions().
  roleKeys: Array<{ key: string; schoolId: Types.ObjectId | null }>;
  createdAt: Date;
  updatedAt: Date;
  createdBy: Types.ObjectId | null;
  updatedBy: Types.ObjectId | null;
  deletedAt: Date | null;
}

const userSchema = new Schema<UserDoc>(
  {
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      unique: true,
      index: true,
    },
    emailVerifiedAt: { type: Date, default: null },
    passwordHash: { type: String, default: null, select: false },
    authProviders: {
      type: [String],
      enum: ["password", "google", "facebook"],
      default: ["password"],
    },
    googleId: {
      type: String,
      default: null,
      // Partial index: terapkan keunikan hanya pada dokumen yang googleId-nya berupa
      // string. Sparse-unique saja akan bentrok pada dokumen `null` kedua di Mongo 7+,
      // jadi kita filter secara eksplisit.
      index: {
        unique: true,
        partialFilterExpression: { googleId: { $type: "string" } },
      },
    },
    facebookId: {
      type: String,
      default: null,
      index: {
        unique: true,
        partialFilterExpression: { facebookId: { $type: "string" } },
      },
    },
    firstName: { type: String, required: true, trim: true },
    lastName: { type: String, required: true, trim: true },
    avatarUrl: { type: String, default: null },
    phone: encryptedPathOptions(),
    dateOfBirth: encryptedPathOptions(),
    address: encryptedPathOptions(),
    isActive: { type: Boolean, default: false, index: true },
    isPlatformUser: { type: Boolean, default: false, index: true },
    failedLoginAttempts: { type: Number, default: 0 },
    lockedUntil: { type: Date, default: null },
    lastLoginAt: { type: Date, default: null },
    roleKeys: {
      type: [
        new Schema(
          {
            key: { type: String, required: true },
            schoolId: { type: Schema.Types.ObjectId, ref: "School", default: null },
          },
          { _id: false },
        ),
      ],
      default: [],
      index: true,
    },
    ...baseSchemaFields(),
  },
  {
    timestamps: true,
    versionKey: false,
    toJSON: {
      transform(_doc, ret) {
        // Hapus field khusus server & blob terenkripsi dari output JSON secara default.
        const r = ret as Record<string, unknown>;
        delete r.passwordHash;
        delete r.failedLoginAttempts;
        delete r.lockedUntil;
        delete r.phone;
        delete r.dateOfBirth;
        delete r.address;
        return ret;
      },
    },
  },
);

applySoftDelete(userSchema);
applyEncryptedUpdates(userSchema);

export const User: Model<UserDoc> = model<UserDoc>("User", userSchema);
