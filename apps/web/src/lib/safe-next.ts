// Penanganan `?next=` untuk alur bolak-balik login. Hanya path relatif same-origin
// yang diizinkan (mencegah open redirect lewat `?next=https://evil/...` atau
// protocol-relative `//evil`); query string dan hash dipertahankan agar tautan
// yang membawa token (mis. /admin-transfer?token=...) tetap utuh setelah login.

const PROBE_ORIGIN = "https://next.invalid";

export function safeNextPath(raw: string | null | undefined): string | null {
  if (!raw) return null;
  if (!raw.startsWith("/") || raw.startsWith("//")) return null;
  // Browser memperlakukan "\" seperti "/" pada URL, sehingga "/\evil.example" sama dengan "//evil.example".
  // Karakter kontrol dihapus oleh parser URL dan dapat menyembunyikan trik yang sama.
  for (const ch of raw) {
    const code = ch.charCodeAt(0);
    if (ch === "\\" || code < 0x20 || code === 0x7f) return null;
  }
  let url: URL;
  try {
    url = new URL(raw, PROBE_ORIGIN);
  } catch {
    return null;
  }
  if (url.origin !== PROBE_ORIGIN) return null;
  return `${url.pathname}${url.search}${url.hash}`;
}

/** Lokasi saat ini sebagai nilai `?next=`: path + query + hash. */
export function currentNextPath(location: { pathname: string; search: string; hash: string }) {
  return `${location.pathname}${location.search}${location.hash}`;
}

/** `/login?next=...` untuk lokasi tertentu (kembali ke `/login` biasa jika tidak aman). */
export function loginHref(next: string | null | undefined): string {
  const safe = safeNextPath(next);
  return safe ? `/login?next=${encodeURIComponent(safe)}` : "/login";
}
