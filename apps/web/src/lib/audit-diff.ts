// Membandingkan snapshot sebelum/sesudah pada baris audit_logs → daftar field
// yang berubah, untuk tampilan detail log audit. Fungsi murni agar mudah diuji unit.

export interface AuditChange {
  field: string;
  before: unknown;
  after: unknown;
}

// Field pembukuan yang selalu berubah tiap simpan; tidak menjelaskan inti perubahan.
const NOISE = new Set([
  "_id",
  "id",
  "__v",
  "schoolId",
  "createdAt",
  "updatedAt",
  "createdBy",
  "updatedBy",
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function same(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

const OBJECT_ID_PARTS = ["i0", "i1", "i2", "i3"] as const;

// Baris audit lama menyimpan ObjectId lewat field internalnya — empat angka 24-bit
// {"i0":.., "i1":.., "i2":.., "i3":..} — alih-alih string heksadesimal. Baris
// yang ditulis setelahnya berupa string biasa; keduanya dibaca kembali sebagai id yang sama.
function legacyObjectId(value: Record<string, unknown>): string | null {
  const keys = Object.keys(value);
  if (keys.length !== OBJECT_ID_PARTS.length) return null;
  let hex = "";
  for (const part of OBJECT_ID_PARTS) {
    const n = value[part];
    if (typeof n !== "number" || !Number.isInteger(n) || n < 0 || n > 0xffffff) return null;
    hex += n.toString(16).padStart(6, "0");
  }
  return hex;
}

/** Nilai snapshot dengan objek ObjectId lama yang diubah menjadi string id. */
export function normalizeAuditValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(normalizeAuditValue);
  if (!isRecord(value)) return value;
  const id = legacyObjectId(value);
  if (id) return id;
  return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, normalizeAuditValue(v)]));
}

export function auditChanges(before: unknown, after: unknown): AuditChange[] {
  const b = normalizeAuditValue(before ?? null);
  const a = normalizeAuditValue(after ?? null);
  if (b === null && a === null) return [];
  if (!isRecord(b) && !isRecord(a)) {
    return same(b, a) ? [] : [{ field: "value", before: b, after: a }];
  }
  const from = isRecord(b) ? b : {};
  const to = isRecord(a) ? a : {};
  const fields = [...new Set([...Object.keys(from), ...Object.keys(to)])].filter(
    (k) => !NOISE.has(k),
  );
  return fields
    .filter((k) => !same(from[k], to[k]))
    .map((k) => ({ field: k, before: from[k], after: to[k] }));
}

/** Satu nilai snapshot sebagai teks tampilan singkat. */
export function formatAuditValue(raw: unknown): string {
  const value = normalizeAuditValue(raw);
  if (value === undefined || value === null || value === "") return "–";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  return JSON.stringify(value);
}
