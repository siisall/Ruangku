import { z } from "zod";
import { INSTITUTION_TYPES } from "@ruangku/types/roles";
import { email, phone, strongPassword } from "./common.js";

export const signupSchoolSchema = z
  .object({
    institutionName: z.string().trim().min(2).max(120),
    institutionType: z.enum(INSTITUTION_TYPES),
    address: z.string().trim().min(2).max(240),
    contactEmail: email,
    contactPhone: phone,
    expectedStudentCount: z.coerce.number().int().nonnegative().max(1_000_000),
    admin: z
      .object({
        firstName: z.string().trim().min(1).max(80),
        lastName: z.string().trim().min(1).max(80),
        email,
        password: strongPassword,
      })
      .strict(),
  })
  .strict();

export type SignupSchoolInput = z.infer<typeof signupSchoolSchema>;

// Pendaftaran sekolah cepat untuk pengguna yang sudah login
// (biasanya setelah login Google). Field sekolah sama seperti signupSchoolSchema,
// tanpa blok admin — pengguna yang memanggil adalah admin tersebut.
export const quickSignupSchoolSchema = z
  .object({
    institutionName: z.string().trim().min(2).max(120),
    institutionType: z.enum(INSTITUTION_TYPES),
    address: z.string().trim().min(2).max(240),
    contactEmail: email,
    contactPhone: phone,
    expectedStudentCount: z.coerce.number().int().nonnegative().max(1_000_000),
  })
  .strict();

export type QuickSignupSchoolInput = z.infer<typeof quickSignupSchoolSchema>;

// Profil sekolah, diubah oleh admin sekolah dari Pengaturan. Setiap field
// opsional (PATCH); status dan kepemilikan tidak pernah berubah di sini.
export const updateSchoolProfileSchema = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    type: z.enum(INSTITUTION_TYPES).optional(),
    address: z.string().trim().min(2).max(240).optional(),
    contactEmail: email.optional(),
    contactPhone: phone.optional(),
    expectedStudentCount: z.coerce.number().int().nonnegative().max(1_000_000).optional(),
    // Tag BCP 47 seperti "id-ID"; kode ISO 4217 seperti "IDR".
    locale: z
      .string()
      .trim()
      .regex(/^[a-z]{2,3}(-[A-Z]{2})?$/u, "Gunakan format locale seperti id-ID.")
      .optional(),
    currency: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{3}$/u, "Gunakan kode mata uang 3 huruf seperti IDR.")
      .optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, { message: "Tidak ada yang diperbarui." });

export type UpdateSchoolProfileInput = z.infer<typeof updateSchoolProfileSchema>;
