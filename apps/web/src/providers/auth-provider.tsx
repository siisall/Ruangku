"use client";

import { createContext, useContext, useEffect, useCallback } from "react";
import { api, ApiError } from "@/lib/api-client";
import type { AuthUser } from "@/lib/permissions";
import { useSessionStore } from "@/stores/session-store";

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  refresh: () => Promise<void>;
  setUser: (user: AuthUser | null) => void;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const user = useSessionStore((s) => s.user);
  const loading = useSessionStore((s) => s.loading);
  const setUser = useSessionStore((s) => s.setUser);
  const setLoading = useSessionStore((s) => s.setLoading);
  const markHydrated = useSessionStore((s) => s.markHydrated);
  const reset = useSessionStore((s) => s.reset);

  const refresh = useCallback(async () => {
    // Jangan ubah loading=true jika sudah ada user tersimpan — menjaga header agar tidak
    // berkedip ke versi logout saat /auth/me memvalidasi ulang di latar belakang.
    // Loading hanya ditampilkan saat benar-benar mulai dari kosong.
    const cached = useSessionStore.getState().user;
    if (!cached) setLoading(true);
    try {
      const data = await api.get<AuthUser>("/auth/me");
      setUser(data);
    } catch (err) {
      // 401 adalah hasil normal "tidak ada sesi". Selain itu (CORS, jaringan,
      // akun ditangguhkan) perlu ditampilkan agar bug "sudah login tapi header
      // terlihat logout" tidak tersembunyi.
      if (!(err instanceof ApiError) || err.status !== 401) {
        console.error("[auth] /auth/me gagal:", err);
        // Gangguan jaringan / tak dikenal: pertahankan user yang di-cache — belum ada
        // bukti sesinya tidak valid, hanya jaringannya yang sedang bermasalah.
        // Header tetap wajar sampai kita mendapat jawaban yang jelas.
      } else {
        // 401 pasti dari server — sesi benar-benar berakhir. Bersihkan.
        setUser(null);
      }
    } finally {
      markHydrated();
    }
  }, [setUser, setLoading, markHydrated]);

  // Menentukan apakah pengguna mungkin memiliki sesi yang perlu diperiksa. Jika store
  // tersimpan maupun cookie CSRF sama-sama kosong, jelas sedang logout — lewati /auth/me.
  // Menghindari 401 berisik di /login, /signup, dan setiap halaman publik.
  const hasSessionHint = useCallback((): boolean => {
    if (useSessionStore.getState().user) return true;
    if (typeof document === "undefined") return false;
    return /(?:^|; )ruangku_csrf=/u.test(document.cookie);
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.post<{ ok: true }>("/auth/logout");
    } catch {
      // Meski logout di sisi server gagal (sesi sudah kedaluwarsa, jaringan mati),
      // tetap bersihkan sisi klien. State basi lebih buruk daripada kosong.
    } finally {
      // 1. Hapus state Zustand di memori (middleware persist otomatis menyinkronkan
      //    ke localStorage — mengatur `ruangku.session` menjadi null).
      reset();
      // 2. Pengaman ganda: hapus kunci persist langsung jika ada yang memodifikasinya.
      //    Ini juga membersihkan sisa state Zustand dari versi skema lama.
      if (typeof window !== "undefined") {
        try {
          window.localStorage.removeItem("ruangku.session");
        } catch {
          // localStorage bisa dinonaktifkan — bukan fatal.
        }
        // Pembersihan best-effort cookie yang bisa dibaca klien. Cookie httpOnly
        // (ruangku_access, ruangku_refresh) dihapus oleh clearAuthCookies() di
        // /auth/logout API; hanya ruangku_csrf yang terjangkau JS, jadi hapus juga
        // secara eksplisit jika balasan server tidak sampai.
        document.cookie = "ruangku_csrf=; Max-Age=0; Path=/; SameSite=Lax";
      }
    }
  }, [reset]);

  // Bootstrap sekali saat mount. Tiga cabang:
  // 1. Ada user tersimpan → tampilkan segera, validasi ulang di latar belakang
  // 2. Belum ada user tersimpan tapi cookie CSRF ada → cek awal lewat /auth/me
  // 3. Keduanya tidak ada → jelas sedang logout, lewati panggilan jaringan
  useEffect(() => {
    if (useSessionStore.getState().user) {
      setLoading(false);
      void refresh();
      return;
    }
    if (hasSessionHint()) {
      void refresh();
      return;
    }
    // Benar-benar logout — tandai hydrated agar komponen tidak menunggu `loading`.
    markHydrated();
  }, [refresh, setLoading, markHydrated, hasSessionHint]);

  // Validasi ulang saat tab kembali fokus atau kembali online — menangkap kasus
  // sesi kedaluwarsa atau baru dibuat di tab lain. Lewati jika tidak ada petunjuk
  // sesi agar halaman publik tidak ikut refetch.
  useEffect(() => {
    const onFocus = (): void => {
      if (!hasSessionHint()) return;
      void refresh();
    };
    window.addEventListener("focus", onFocus);
    window.addEventListener("online", onFocus);
    return () => {
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("online", onFocus);
    };
  }, [refresh, hasSessionHint]);

  return (
    <AuthContext.Provider value={{ user, loading, refresh, setUser, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth harus digunakan di dalam <AuthProvider>");
  return ctx;
}
