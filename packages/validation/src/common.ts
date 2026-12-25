import { z } from "zod";

export const objectId = z
  .string()
  .regex(/^[0-9a-fA-F]{24}$/u, "harus berupa ObjectId hex 24 karakter");

export const email = z.string().trim().toLowerCase().email();

export const phone = z
  .string()
  .trim()
  .regex(/^\+?[0-9\s-]{7,20}$/u, "harus berupa nomor telepon yang valid");

export const paginationQuery = z.object({
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().max(100).default(20),
  sort: z.string().trim().optional(),
});

export type PaginationQuery = z.infer<typeof paginationQuery>;

// Flag query string. `z.coerce.boolean()` menggunakan `Boolean(value)`, sehingga string
// "false" akan terbaca sebagai true; terima hanya ejaan yang umum dipakai pada URL.
export const queryBoolean = z
  .union([z.boolean(), z.enum(["true", "false", "1", "0"])])
  .transform((value) => value === true || value === "true" || value === "1");

// Kebijakan kata sandi bersama — digunakan oleh signup, reset-password, dan pembaruan
// kata sandi oleh admin. Pesan ditampilkan langsung kepada pengguna di dekat field.
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;

export const strongPassword = z
  .string()
  .min(PASSWORD_MIN_LENGTH, `Kata sandi minimal ${PASSWORD_MIN_LENGTH} karakter.`)
  .max(PASSWORD_MAX_LENGTH, `Kata sandi maksimal ${PASSWORD_MAX_LENGTH} karakter.`)
  .regex(/[A-Z]/u, "Kata sandi harus mengandung huruf kapital.")
  .regex(/[a-z]/u, "Kata sandi harus mengandung huruf kecil.")
  .regex(/\d/u, "Kata sandi harus mengandung angka.");

/**
 * Mencerminkan skema Zod strongPassword sebagai daftar predikat agar klien
 * dapat menampilkan checklist langsung tanpa menjalankan ulang Zod di setiap ketikan.
 * Pastikan selalu sinkron dengan skema di atas.
 */
export const passwordRules = [
  {
    id: "length",
    label: `Minimal ${PASSWORD_MIN_LENGTH} karakter`,
    test: (v: string) => v.length >= PASSWORD_MIN_LENGTH,
  },
  { id: "uppercase", label: "Satu huruf kapital", test: (v: string) => /[A-Z]/u.test(v) },
  { id: "lowercase", label: "Satu huruf kecil", test: (v: string) => /[a-z]/u.test(v) },
  { id: "digit", label: "Satu angka", test: (v: string) => /\d/u.test(v) },
] as const;

export type PasswordRuleId = (typeof passwordRules)[number]["id"];

// ———— Skema PATCH ————
// Zod 4 menerapkan `.default()` di dalam `.partial()`, sehingga `createX.partial()` akan
// mengubah PATCH `{ name }` menjadi `{ name, description: "", subjectIds: [] }`
// dan menghapus field yang tidak dikirim secara diam-diam. Skema update dibuat dengan
// `patchSchema()` sebagai gantinya: setiap field opsional, default dihapus, dan strict.
type Undefaulted<T> =
  T extends z.ZodDefault<infer Inner>
    ? Inner
    : T extends z.ZodOptional<z.ZodDefault<infer Inner>>
      ? Inner
      : T extends z.ZodOptional<infer Inner>
        ? Inner
        : T;

function withoutDefault(field: z.ZodType): z.ZodType {
  if (field instanceof z.ZodDefault) return withoutDefault(field.unwrap() as z.ZodType);
  if (field instanceof z.ZodOptional) return withoutDefault(field.unwrap() as z.ZodType);
  return field;
}

export function patchSchema<S extends z.ZodRawShape>(schema: z.ZodObject<S>) {
  const shape: Record<string, z.ZodType> = {};
  for (const [key, field] of Object.entries(schema.shape)) {
    shape[key] = withoutDefault(field as z.ZodType).optional();
  }
  return z.object(shape as { [K in keyof S]: z.ZodOptional<Undefaulted<S[K]>> }).strict();
}
