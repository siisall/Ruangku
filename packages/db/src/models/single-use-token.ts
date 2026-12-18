import { Schema, model, type Model, type Types } from "mongoose";

// Token sekali pakai yang dibatasi waktu. Dipakai untuk:
//   - reset password
//   - verifikasi email
//   - penerimaan transfer admin
//
// Token disimpan dalam bentuk hash (SHA-256); plaintext hanya pernah dikirim ke
// email pemiliknya.

export type SingleUseTokenPurpose = "password_reset" | "email_verification" | "admin_transfer";

export interface SingleUseTokenDoc {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  purpose: SingleUseTokenPurpose;
  tokenHash: string;
  // Payload opsional (misalnya untuk admin_transfer: { schoolId, fromUserId, toUserId })
  payload: Record<string, unknown>;
  consumedAt: Date | null;
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const SingleUseTokenSchema = new Schema<SingleUseTokenDoc>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    purpose: {
      type: String,
      enum: ["password_reset", "email_verification", "admin_transfer"],
      required: true,
      index: true,
    },
    tokenHash: { type: String, required: true, unique: true, index: true },
    payload: { type: Schema.Types.Mixed, default: {} },
    consumedAt: { type: Date, default: null },
    // Di-index oleh TTL index di bawah. Index biasa kedua `expiresAt_1` pada key
    // yang sama membuat MongoDB menolak index TTL-nya, sehingga token tidak pernah kedaluwarsa.
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true, versionKey: false },
);

SingleUseTokenSchema.index(
  { expiresAt: 1 },
  { expireAfterSeconds: 60 * 60 * 24, name: "ttl_after_expiry" },
);

export const SingleUseToken: Model<SingleUseTokenDoc> = model<SingleUseTokenDoc>(
  "SingleUseToken",
  SingleUseTokenSchema,
);
