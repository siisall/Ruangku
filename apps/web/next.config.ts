import type { NextConfig } from "next";

// Pakai `||` (bukan `??`): file env membiarkan key kosong sebagai "" — anggap kosong sebagai belum diisi.
const APP_URL = process.env.NEXT_PUBLIC_APP_URL || "https://ruangku.com";
// Di production, API berjalan di /api/v1 pada host yang sama.
// Di dev berjalan di localhost:8000; kita mem-proxy /api/* lewat Next agar
// browser melihat API sebagai same-origin. Ini membuat cookie sesi menjadi
// first-party (bebas masalah SameSite/cross-port) dan menghapus path CORS
// sepenuhnya. INTERNAL_API_URL memungkinkan ops mengganti target di prod.
const INTERNAL_API_URL = process.env.INTERNAL_API_URL || "http://localhost:8000";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${INTERNAL_API_URL}/api/:path*` }];
  },
  // Package workspace bersama memakai ekstensi import `.js` bergaya NodeNext
  // di file TypeScript agar API bisa me-resolve ESM lewat tsx / tsc.
  // Next.js mem-bundle-nya lewat pipeline TS-nya sendiri saat didaftarkan di sini.
  //
  // Kita menjalankan webpack (lihat scripts) karena Turbopack belum mendukung
  // `experimental.extensionAlias`, sehingga rewrite `.js` -> `.ts` di bawah ini
  // diperlukan untuk source workspace yang di-transpile.
  transpilePackages: ["@ruangku/types", "@ruangku/validation", "@ruangku/ui", "@ruangku/config"],
  typedRoutes: true,
  experimental: {
    extensionAlias: {
      ".js": [".ts", ".tsx", ".js"],
      ".mjs": [".mts", ".mjs"],
      ".cjs": [".cts", ".cjs"],
    },
  },
  images: {
    formats: ["image/avif", "image/webp"],
    remotePatterns: [],
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
  env: { NEXT_PUBLIC_APP_URL: APP_URL },
};

export default nextConfig;
