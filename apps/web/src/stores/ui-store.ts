"use client";

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";

// Zustand memegang flag UI lintas komponen. Status ciut sidebar desktop
// (256px ↔ 64px) diingat di antara reload halaman.
interface UiState {
  sidebarCollapsed: boolean;
  toggleSidebar: () => void;
}

export const useUiStore = create<UiState>()(
  persist(
    (set) => ({
      sidebarCollapsed: false,
      toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
    }),
    {
      name: "ruangku.ui",
      version: 1,
      storage: createJSONStorage(() => localStorage),
    },
  ),
);
