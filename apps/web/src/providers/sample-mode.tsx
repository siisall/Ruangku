"use client";

import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { isDemoPage, setDemoMode } from "@/lib/demo/mode";

interface SampleModeValue {
  /** Data contoh sedang ditampilkan di halaman ini. */
  on: boolean;
  /** Pengguna mengaktifkan mode contoh (mungkin tidak berlaku di halaman ini). */
  wanted: boolean;
  /** Halaman ini dapat berjalan menggunakan data contoh. */
  available: boolean;
  busy: boolean;
  toggle: () => void;
}

const SampleModeContext = createContext<SampleModeValue>({
  on: false,
  wanted: false,
  available: false,
  busy: false,
  toggle: () => undefined,
});

export function SampleModeProvider({ children }: { children: React.ReactNode }) {
  const qc = useQueryClient();
  const pathname = usePathname();
  const [wanted, setWanted] = useState(false);
  const [busy, setBusy] = useState(false);
  // Data contoh hanya berlaku untuk halaman yang dilayani penuh oleh sekolah demo;
  // di halaman lain tetap tampil data asli agar tidak mencampur data demo dan asli.
  const available = isDemoPage(pathname);
  const on = wanted && available;

  // Arahkan ulang API client (data sekolah ↔ sekolah demo) dan hapus semua hasil cache
  // setiap kali mode efektif berubah — saat toggle atau saat berpindah antara halaman
  // data contoh dan data asli. Layout effect berjalan sebelum query halaman baru berlangganan
  // dan fetch, sehingga langsung melihat mode yang tepat.
  const applied = useRef(false);
  useLayoutEffect(() => {
    if (applied.current === on) return;
    applied.current = on;
    setDemoMode(on);
    void qc.resetQueries();
  }, [on, qc]);

  // Meninggalkan dashboard (unmount) selalu kembali ke data asli.
  useEffect(() => () => setDemoMode(false), []);

  // Mengaktifkan mode contoh akan membuat ulang sekolah demo baru.
  function toggle() {
    if (busy) return;
    const next = !wanted;
    if (next && !available) return;
    setBusy(true);
    void (async () => {
      try {
        if (next) {
          const { resetDemoDb } = await import("@/lib/demo/server");
          resetDemoDb();
        }
        setWanted(next);
      } finally {
        setBusy(false);
      }
    })();
  }

  return (
    <SampleModeContext.Provider value={{ on, wanted, available, busy, toggle }}>
      {children}
    </SampleModeContext.Provider>
  );
}

export function useSampleMode(): SampleModeValue {
  return useContext(SampleModeContext);
}

export function SampleDataButton() {
  const { wanted, available, busy, toggle } = useSampleMode();
  return (
    <button
      type="button"
      onClick={toggle}
      disabled={busy || (!wanted && !available)}
      title={!wanted && !available ? "Data contoh tidak tersedia di halaman ini." : undefined}
      className="border-border hover:bg-muted inline-flex h-10 items-center rounded-full border px-4 text-sm font-medium transition-colors duration-300 ease-in-out disabled:opacity-60"
    >
      {busy ? "Memuat..." : wanted ? "Tampilkan data asli" : "Muat data contoh"}
    </button>
  );
}
