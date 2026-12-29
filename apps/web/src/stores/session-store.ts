"use client";

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import type { AuthUser } from "@/lib/permissions";

// Zustand memegang bentuk sesi di sisi klien. Kami hanya menyimpan field `user`
// ke localStorage agar reload halaman tidak mengedipkan header versi logout saat
// /auth/me memvalidasi ulang. Server tetap otoritatif — AuthProvider memvalidasi
// ulang di latar belakang dan membersihkan store saat 401.
//
// Yang sengaja TIDAK disimpan:
// - loading / hydrated: harus reset ke "memeriksa" pada setiap pemuatan halaman baru
// - token atau cookie sesi: itu disimpan di cookie httpOnly, bukan di sini
interface SessionState {
  user: AuthUser | null;
  loading: boolean;
  hydrated: boolean;
  setUser: (user: AuthUser | null) => void;
  setLoading: (loading: boolean) => void;
  markHydrated: () => void;
  reset: () => void;
}

export const useSessionStore = create<SessionState>()(
  persist(
    (set) => ({
      user: null,
      loading: true,
      hydrated: false,
      setUser: (user) => set({ user }),
      setLoading: (loading) => set({ loading }),
      markHydrated: () => set({ hydrated: true, loading: false }),
      reset: () => set({ user: null, loading: false, hydrated: true }),
    }),
    {
      name: "ruangku.session",
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({ user: state.user }),
    },
  ),
);

export const useSessionUser = (): AuthUser | null => useSessionStore((s) => s.user);
export const useSessionLoading = (): boolean => useSessionStore((s) => s.loading);
