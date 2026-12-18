import { Schema, model, type Model, type Types } from "mongoose";

export interface RefreshTokenDoc {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  tokenHash: string;
  // Untuk rotasi: saat dirotasi, baris diperbarui dengan replacedByTokenHash
  // dan revokedAt di-set. Baris baru dimasukkan. Baris lama disimpan untuk audit (masa tenggang 24 jam).
  replacedByTokenHash: string | null;
  revokedAt: Date | null;
  ip: string | null;
  userAgent: string | null;
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const RefreshTokenSchema = new Schema<RefreshTokenDoc>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    tokenHash: { type: String, required: true, unique: true, index: true },
    replacedByTokenHash: { type: String, default: null },
    revokedAt: { type: Date, default: null },
    ip: { type: String, default: null },
    userAgent: { type: String, default: null },
    // Di-index oleh TTL index di bawah. Index biasa kedua `expiresAt_1` pada key
    // yang sama membuat MongoDB menolak index TTL-nya, sehingga token tidak pernah kedaluwarsa.
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true, versionKey: false },
);

// Mongo TTL: hapus token 30 hari setelah kedaluwarsa agar koleksi tetap ramping.
RefreshTokenSchema.index(
  { expiresAt: 1 },
  { expireAfterSeconds: 60 * 60 * 24 * 30, name: "ttl_after_expiry" },
);

export const RefreshToken: Model<RefreshTokenDoc> = model<RefreshTokenDoc>(
  "RefreshToken",
  RefreshTokenSchema,
);
