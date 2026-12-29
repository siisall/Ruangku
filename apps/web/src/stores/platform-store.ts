"use client";

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";

export type SchoolStatusFilter = "all" | "pending_approval" | "active" | "suspended" | "rejected";

// State UI khusus klien yang tetap bertahan saat pindah route atau reload tab.
// Disimpan ke localStorage agar pilihan filter super admin tidak ter-reset setiap
// kali berpindah halaman. Jangan pernah menyimpan data server di sini.
interface PlatformState {
  schoolStatusFilter: SchoolStatusFilter;
  searchQuery: string;
  setSchoolStatusFilter: (s: SchoolStatusFilter) => void;
  setSearchQuery: (q: string) => void;
  resetFilters: () => void;
}

export const usePlatformStore = create<PlatformState>()(
  persist(
    (set) => ({
      schoolStatusFilter: "all",
      searchQuery: "",
      setSchoolStatusFilter: (schoolStatusFilter) => set({ schoolStatusFilter }),
      setSearchQuery: (searchQuery) => set({ searchQuery }),
      resetFilters: () => set({ schoolStatusFilter: "all", searchQuery: "" }),
    }),
    {
      name: "ruangku:platform",
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({
        schoolStatusFilter: s.schoolStatusFilter,
        searchQuery: s.searchQuery,
      }),
    },
  ),
);
