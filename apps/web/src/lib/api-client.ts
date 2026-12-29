// API client browser dengan dukungan CSRF, cookie kredensial, dan format envelope standar.
// Request /api/* diarahkan melalui origin web di produksi (same-origin);
// tetap mengizinkan API_BASE_URL absolut untuk development lokal.

import { env } from "./env";
import { isDemoMode, isDemoPath } from "./demo/mode";

const CSRF_COOKIE = "ruangku_csrf";
const MUTATING = new Set(["POST", "PUT", "PATCH", "DELETE"]);

function readCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const m = new RegExp(`(?:^|; )${name.replace(/[.$?*|{}()[\]\\/+^]/g, "\\$&")}=([^;]*)`, "u").exec(
    document.cookie,
  );
  return m ? decodeURIComponent(m[1]!) : null;
}

export interface ApiSuccess<T> {
  success: true;
  data: T;
  meta?: Record<string, unknown>;
}
export interface ApiFailure {
  success: false;
  error: { code: string; message: string; details?: unknown; requestId?: string };
}
export type ApiResponse<T> = ApiSuccess<T> | ApiFailure;

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;
  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  query?: Record<string, string | number | boolean | undefined>;
  signal?: AbortSignal;
  withMeta?: boolean;
}

// Refresh senyap: pada 401 pertama, panggilan bersamaan digabungkan menjadi satu
// /auth/refresh lalu request asli dicoba ulang sekali. Endpoint yang merupakan bagian
// dari alur refresh (atau memang tidak memerlukan login) melewatinya agar tidak
// terjadi loop pada sesi yang benar-benar sudah berakhir.
const NO_REFRESH_PATHS = new Set([
  "/auth/refresh",
  "/auth/login",
  "/auth/register",
  "/auth/google",
  "/auth/csrf",
  "/auth/forgot-password",
  "/auth/reset-password",
  "/auth/verify-email",
  "/auth/verify-email/code",
]);

let refreshInFlight: Promise<boolean> | null = null;

async function tryRefresh(): Promise<boolean> {
  if (refreshInFlight) return refreshInFlight;
  refreshInFlight = (async () => {
    try {
      const res = await fetch(buildUrl("/auth/refresh").toString(), {
        method: "POST",
        headers: { Accept: "application/json" },
        credentials: "include",
      });
      return res.ok;
    } catch {
      return false;
    } finally {
      // Lepas singleton pada tick berikutnya agar pemanggil bersamaan mendapat
      // hasil yang sama, sementara request berikutnya dapat mencoba refresh baru.
      setTimeout(() => {
        refreshInFlight = null;
      }, 0);
    }
  })();
  return refreshInFlight;
}

function buildUrl(path: string): URL {
  // API_BASE_URL dapat berupa URL absolut ("http://localhost:8000/api/v1") atau
  // relatif ("/api/v1"). Untuk kasus relatif dibutuhkan base dari origin dokumen browser.
  if (path.startsWith("http")) return new URL(path);
  const combined = `${env.API_BASE_URL}${path}`;
  if (combined.startsWith("http")) return new URL(combined);
  const base = typeof window !== "undefined" ? window.location.origin : "http://localhost";
  return new URL(combined, base);
}

async function request<T>(path: string, opts: RequestOptions = {}, isRetry = false): Promise<T> {
  const method = opts.method ?? "GET";

  // Mode demo: data sekolah diambil dari sekolah demo di browser dengan format
  // envelope yang sama seperti API. Dimuat saat dibutuhkan agar tidak membebani penggunaan normal.
  if (isDemoMode() && isDemoPath(path)) {
    const { demoRequest } = await import("./demo/server");
    const res = await demoRequest(method, path, opts.query, opts.body);
    if (res.status === 204) return undefined as T;
    if (opts.withMeta) return { success: true, data: res.data, meta: res.meta } as T;
    return res.data as T;
  }

  const url = buildUrl(path);
  if (opts.query) {
    for (const [k, v] of Object.entries(opts.query)) {
      if (v !== undefined) url.searchParams.set(k, String(v));
    }
  }

  const headers: Record<string, string> = {
    Accept: "application/json",
  };
  if (opts.body !== undefined) headers["Content-Type"] = "application/json";
  if (MUTATING.has(method)) {
    const csrf = readCookie(CSRF_COOKIE);
    if (csrf) headers["x-csrf-token"] = csrf;
  }

  const res = await fetch(url.toString(), {
    method,
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    credentials: "include",
    signal: opts.signal,
  });

  let payload: ApiResponse<T> | null = null;
  try {
    payload = (await res.json()) as ApiResponse<T>;
  } catch {
    // non-JSON
  }

  if (res.status === 401 && !isRetry && !NO_REFRESH_PATHS.has(path)) {
    // Lewati refresh jika tidak ada indikator sesi. Cookie CSRF dibuat saat
    // login/refresh dan dihapus saat logout — ketiadaannya berarti tidak ada sesi
    // untuk diperbarui sehingga /auth/refresh hanya akan menghasilkan 401 sia-sia.
    if (readCookie(CSRF_COOKIE)) {
      const refreshed = await tryRefresh();
      if (refreshed) {
        return request<T>(path, opts, true);
      }
    }
  }

  // 204 No Content (mis. DELETE) tidak membawa envelope — sukses tanpa data.
  if (res.status === 204) return undefined as T;

  if (!res.ok || !payload || payload.success === false) {
    const code = payload && payload.success === false ? payload.error.code : "INTERNAL_ERROR";
    const message = payload && payload.success === false ? payload.error.message : res.statusText;
    const details = payload && payload.success === false ? payload.error.details : undefined;
    throw new ApiError(res.status, code, message, details);
  }
  if (opts.withMeta) return payload as unknown as T;
  return payload.data;
}

export interface Page<T> {
  items: T;
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

async function requestPage<T>(path: string, query?: RequestOptions["query"]): Promise<Page<T>> {
  const payload = await request<ApiSuccess<T>>(path, { method: "GET", query, withMeta: true });
  const pagination = payload.meta?.pagination as
    { page?: number; pageSize?: number; total?: number; totalPages?: number } | undefined;
  const items = payload.data;
  const total = pagination?.total ?? (Array.isArray(items) ? items.length : 0);
  return {
    items,
    page: pagination?.page ?? 1,
    pageSize: pagination?.pageSize ?? total,
    total,
    totalPages: pagination?.totalPages ?? 1,
  };
}

export const api = {
  get: <T>(path: string, opts?: Omit<RequestOptions, "method" | "body">) =>
    request<T>(path, { ...opts, method: "GET" }),
  post: <T>(path: string, body?: unknown, opts?: Omit<RequestOptions, "method" | "body">) =>
    request<T>(path, { ...opts, method: "POST", body }),
  put: <T>(path: string, body?: unknown, opts?: Omit<RequestOptions, "method" | "body">) =>
    request<T>(path, { ...opts, method: "PUT", body }),
  patch: <T>(path: string, body?: unknown, opts?: Omit<RequestOptions, "method" | "body">) =>
    request<T>(path, { ...opts, method: "PATCH", body }),
  delete: <T>(path: string, opts?: Omit<RequestOptions, "method" | "body">) =>
    request<T>(path, { ...opts, method: "DELETE" }),
  getPage: <T>(path: string, query?: RequestOptions["query"]) => requestPage<T>(path, query),
};

// Pembantu: pastikan cookie CSRF tersedia sebelum request mutasi pada halaman
// yang belum memanggil /auth/me terlebih dahulu.
export async function ensureCsrf(): Promise<void> {
  await api.get<{ csrfToken: string }>("/auth/csrf");
}
