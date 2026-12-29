// Next 16 proxy.ts — di produksi API dipasang di host yang sama pada /api/v1,
// jadi aplikasi web melakukan tiga hal di sini:
//   1. Di produksi, meneruskan (rewrite) /api/* ke origin API (diatur lewat
//      INTERNAL_API_URL di host).
//   2. Memblokir akses tanpa login ke /app/*, /platform/*, /onboarding/* dengan
//      memeriksa cookie ruangku_access. Pemeriksaan role / permission sebenarnya
//      tetap dilakukan di server; ini hanya pintasan UX untuk kasus "belum login".
//   3. Mengalihkan pengguna yang sudah login menjauh dari /login, /signup, dan
//      halaman reset kata sandi agar tidak terbuka secara tidak sengaja. Keberadaan
//      cookie sudah cukup — halaman tetap akan mengalihkan setelah /auth/me selesai,
//      tetapi melakukannya di edge mencegah kedipan tampilan.

import { NextResponse, type NextRequest } from "next/server";

const ACCESS_COOKIE = "ruangku_access";
const PROTECTED_PREFIXES = ["/app", "/platform", "/onboarding"];
const AUTH_ONLY_PAGES = new Set(["/login", "/signup", "/forgot-password", "/reset-password"]);
const LOGIN_PATH = "/login";
const POST_LOGIN_PATH = "/welcome";

// Tolak apa pun yang bukan path relatif same-origin. Mencegah open redirect
// lewat `?next=https://attacker.example/...`.
function safeNextParam(raw: string | null): string | null {
  if (!raw) return null;
  if (!raw.startsWith("/") || raw.startsWith("//")) return null;
  return raw;
}

export function proxy(request: NextRequest): NextResponse {
  const { pathname } = request.nextUrl;

  // Produksi: teruskan /api/* ke origin API.
  if (process.env.INTERNAL_API_URL && pathname.startsWith("/api/")) {
    const target = new URL(pathname + request.nextUrl.search, process.env.INTERNAL_API_URL);
    return NextResponse.rewrite(target);
  }

  const accessCookie = request.cookies.get(ACCESS_COOKIE);
  const isAuthenticated = Boolean(accessCookie?.value);

  // (3) Sudah login → jangan tampilkan login / signup / reset kata sandi.
  // Kita belum tahu role pengguna di sini (JWT secret tidak ada di edge), jadi
  // arahkan ke /welcome. Halaman itu memeriksa /auth/me lalu meneruskan super admin
  // ke /platform, staf sekolah ke /app, dan membiarkan user biasa di dashboard welcome.
  // Jika ?next= diberikan (mis. pengguna membuka halaman terproteksi lebih dulu),
  // ikuti setelah disanitasi.
  if (isAuthenticated && AUTH_ONLY_PAGES.has(pathname)) {
    const url = request.nextUrl.clone();
    const next = safeNextParam(request.nextUrl.searchParams.get("next"));
    url.pathname = next ?? POST_LOGIN_PATH;
    url.search = "";
    return NextResponse.redirect(url);
  }

  // (2) Belum login → cegah akses ke halaman aplikasi yang dilindungi.
  if (PROTECTED_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    if (!isAuthenticated) {
      const url = request.nextUrl.clone();
      url.pathname = LOGIN_PATH;
      url.searchParams.set("next", pathname);
      return NextResponse.redirect(url);
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/api/:path*",
    "/app/:path*",
    "/platform/:path*",
    "/onboarding/:path*",
    "/login",
    "/signup",
    "/forgot-password",
    "/reset-password",
  ],
};
