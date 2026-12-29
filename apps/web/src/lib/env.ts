// Pembaca env yang aman untuk browser. Nilai NEXT_PUBLIC_* disisipkan Next.js saat build.
//
// `??` hanya kembali ke default jika null/undefined. File .env template menyimpan secret
// opsional sebagai string kosong, yang akan lolos begitu saja oleh `??`. `pick()`
// menormalisasi "" menjadi undefined agar nilai default di bawah benar-benar dipakai.

function pick(value: string | undefined, fallback: string): string {
  return value && value.length > 0 ? value : fallback;
}

export const env = {
  APP_NAME: pick(process.env.NEXT_PUBLIC_APP_NAME, "Ruangku"),
  APP_URL: pick(process.env.NEXT_PUBLIC_APP_URL, "https://ruangku.id"),
  // Path relatif — next.config.ts me-rewrite /api/* ke server API agar cookie
  // tetap first-party. Untuk terhubung ke API remote, isi NEXT_PUBLIC_API_BASE_URL
  // dengan URL lengkap (dan perbarui CORS).
  API_BASE_URL: pick(process.env.NEXT_PUBLIC_API_BASE_URL, "/api/v1"),
  FIREBASE_API_KEY: pick(process.env.NEXT_PUBLIC_FIREBASE_API_KEY, ""),
  FIREBASE_AUTH_DOMAIN: pick(process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN, ""),
  FIREBASE_PROJECT_ID: pick(process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID, ""),
  FIREBASE_APP_ID: pick(process.env.NEXT_PUBLIC_FIREBASE_APP_ID, ""),
  // ID publisher Google AdSense. Diisi di apps/web/.env.production agar hanya build
  // produksi yang memuat iklan; kosong (dev) menonaktifkannya. Nilai tidak valid
  // diabaikan alih-alih mengirim tag script yang rusak.
  ADSENSE_CLIENT: adsenseClient(process.env.NEXT_PUBLIC_ADSENSE_CLIENT),
} as const;

export function adsenseClient(value: string | undefined): string {
  const id = (value ?? "").trim();
  return /^ca-pub-\d{16}$/u.test(id) ? id : "";
}

export function isFirebaseConfigured(): boolean {
  return Boolean(
    env.FIREBASE_API_KEY &&
    env.FIREBASE_AUTH_DOMAIN &&
    env.FIREBASE_PROJECT_ID &&
    env.FIREBASE_APP_ID,
  );
}
