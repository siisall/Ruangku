import { z } from "zod";
import { email, strongPassword } from "./common.js";

export const loginSchema = z
  .object({
    email,
    password: z.string().min(1).max(128),
  })
  .strict();
export type LoginInput = z.infer<typeof loginSchema>;

export const forgotPasswordSchema = z.object({ email }).strict();
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;

export const resetPasswordSchema = z
  .object({
    token: z.string().min(1),
    password: strongPassword,
  })
  .strict();
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;

export const verifyEmailSchema = z.object({ token: z.string().min(1) }).strict();
export type VerifyEmailInput = z.infer<typeof verifyEmailSchema>;

// Pengguna yang belum login menyebutkan email; pengguna yang sudah login boleh tanpa body.
export const resendVerificationSchema = z
  .object({ email: email.optional() })
  .strict()
  .optional()
  .transform((value) => value ?? {});
export type ResendVerificationInput = z.infer<typeof resendVerificationSchema>;

export const verifyEmailCodeSchema = z
  .object({
    email,
    code: z.string().regex(/^\d{6}$/u, "Masukkan kode 6 digit dari email."),
  })
  .strict();
export type VerifyEmailCodeInput = z.infer<typeof verifyEmailCodeSchema>;

// Registrasi mandiri publik. Membuat akun `user` yang belum terafiliasi dengan sekolah.
// confirmPassword hanya divalidasi di sisi klien (lihat register-form.tsx).
export const registerSchema = z
  .object({
    firstName: z.string().trim().min(1).max(80),
    lastName: z.string().trim().min(1).max(80),
    email,
    password: strongPassword,
  })
  .strict();
export type RegisterInput = z.infer<typeof registerSchema>;

// Login Google. Browser memperoleh ID token melalui
// signInWithPopup(GoogleAuthProvider) lalu mengirimkannya ke sini. API memverifikasinya
// terhadap proyek Firebase, kemudian menerbitkan cookie ruangku_access /
// ruangku_refresh yang sama seperti login dengan kata sandi.
export const googleSignInSchema = z
  .object({
    idToken: z.string().min(1).max(8000),
  })
  .strict();
export type GoogleSignInInput = z.infer<typeof googleSignInSchema>;
