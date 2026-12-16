// Env publik yang aman untuk browser (hanya nilai NEXT_PUBLIC_*).

import { z } from "zod";

const ClientEnvSchema = z.object({
  NEXT_PUBLIC_APP_NAME: z.string().default("Ruangku"),
  NEXT_PUBLIC_APP_URL: z.string().url().default("http://localhost:3000"),
  NEXT_PUBLIC_API_BASE_URL: z.string().url().default("http://localhost:4000/api/v1"),
  NEXT_PUBLIC_DEFAULT_LOCALE: z.string().default("id"),
  NEXT_PUBLIC_OG_IMAGE: z.string().default("/opengraph-image"),
  NEXT_PUBLIC_TWITTER_HANDLE: z.string().default("@ruangku"),
  NEXT_PUBLIC_PLAUSIBLE_DOMAIN: z.string().optional(),
  NEXT_PUBLIC_UMAMI_WEBSITE_ID: z.string().optional(),
  // Publisher ID Google AdSense ("ca-pub-" + 16 digit). Kosong = tanpa iklan.
  NEXT_PUBLIC_ADSENSE_CLIENT: z
    .union([
      z.string().regex(/^ca-pub-\d{16}$/u, "must look like ca-pub-0000000000000000"),
      z.literal(""),
    ])
    .optional(),
  // Konfigurasi Firebase Web SDK. Keempatnya harus diisi untuk mengaktifkan login
  // Google di browser; UI menyembunyikan tombol jika salah satunya kosong.
  NEXT_PUBLIC_FIREBASE_API_KEY: z.string().optional(),
  NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: z.string().optional(),
  NEXT_PUBLIC_FIREBASE_PROJECT_ID: z.string().optional(),
  NEXT_PUBLIC_FIREBASE_APP_ID: z.string().optional(),
});

export type ClientEnv = z.infer<typeof ClientEnvSchema>;

export function loadClientEnv(source: Record<string, string | undefined>): ClientEnv {
  return ClientEnvSchema.parse(source);
}
