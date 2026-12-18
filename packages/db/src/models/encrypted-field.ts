import { Schema, type Query } from "mongoose";
import { encryptField, decryptField, isEncryptedField, type EncryptedField } from "../crypto.js";

// Schema subdokumen Mongoose untuk field PII yang dienkripsi dengan envelope encryption.
// Men-set string plaintext akan otomatis mengenkripsinya; saat dibaca akan mengembalikan
// EncryptedField mentah (repository yang menangani dekripsi di batas service agar audit
// log tetap bebas PII secara default).
export const EncryptedFieldSchema = new Schema<EncryptedField>(
  {
    v: { type: Number, required: true },
    keyId: { type: String, required: true },
    iv: { type: String, required: true },
    tag: { type: String, required: true },
    ciphertext: { type: String, required: true },
    wrappedKey: {
      iv: { type: String, required: true },
      tag: { type: String, required: true },
      data: { type: String, required: true },
    },
  },
  { _id: false, versionKey: false },
);

// Helper untuk menandai suatu field sebagai terenkripsi PII pada parent schema.
export function encryptedPathOptions() {
  return {
    type: EncryptedFieldSchema,
    set: (value: string | EncryptedField | null | undefined): EncryptedField | null => {
      if (value === null || value === undefined || value === "") return null;
      if (typeof value === "string") return encryptField(value);
      if (isEncryptedField(value)) return value;
      throw new Error("encrypted path expects a plaintext string or EncryptedField");
    },
    default: null as EncryptedField | null,
  };
}

export function decryptIfPresent(value: EncryptedField | null | undefined): string | null {
  return value ? decryptField(value) : null;
}

type UpdateQuery = Query<unknown, unknown>;

/** Bernilai true untuk path yang dideklarasikan dengan `encryptedPathOptions()`. */
function isEncryptedPath(type: unknown): boolean {
  const sub = (type as { schema?: Schema }).schema;
  return Boolean(sub?.path("ciphertext") && sub.path("wrappedKey.data"));
}

/**
 * Setter pada path terenkripsi hanya berjalan saat nilai di-assign ke dokumen.
 * Query update (`updateOne`, `updateMany`, `findOneAndUpdate`) langsung meng-cast
 * nilai `$set` ke subdokumen EncryptedField, sehingga string plaintext akan gagal
 * dengan CastError. Plugin ini mengenkripsi plaintext — dan mengubah "" menjadi
 * null — pada query update juga, agar setiap route bisa menulis PII dengan cara
 * yang sama. Terapkan ke setiap schema yang memakai encryptedPathOptions().
 */
export function applyEncryptedUpdates(schema: Schema): void {
  const paths: string[] = [];
  schema.eachPath((path, type) => {
    if (isEncryptedPath(type)) paths.push(path);
  });
  if (paths.length === 0) return;

  const toStored = (value: unknown): unknown => {
    if (value === null || value === "") return null;
    if (typeof value === "string") return encryptField(value);
    return value;
  };

  function encryptUpdate(this: UpdateQuery): void {
    const update = this.getUpdate();
    if (!update || Array.isArray(update)) return;
    const top = update as Record<string, unknown>;
    const set = top.$set as Record<string, unknown> | undefined;
    for (const path of paths) {
      if (path in top) top[path] = toStored(top[path]);
      if (set && path in set) set[path] = toStored(set[path]);
    }
  }

  schema.pre("updateOne", encryptUpdate);
  schema.pre("updateMany", encryptUpdate);
  schema.pre("findOneAndUpdate", encryptUpdate);
}
