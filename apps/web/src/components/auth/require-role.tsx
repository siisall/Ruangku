"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import type { Route } from "next";
import type { Role } from "@ruangku/types/roles";
import { LogoLockup } from "@/components/brand/logo-mark";
import { useAuth } from "@/providers/auth-provider";
import { currentNextPath, loginHref } from "@/lib/safe-next";

interface Props {
  // Role yang diizinkan. Role utama pengguna harus termasuk di sini agar konten tampil.
  allow: Role[];
  // Tujuan redirect jika sudah login tetapi role tidak diizinkan. Default ke /welcome
  // yang selalu tersedia untuk role dasar `user`.
  forbiddenRedirect?: string;
  // Tujuan redirect jika belum ada sesi. Default ke /login dengan path + query saat ini
  // sebagai `next=` agar setelah login pengguna kembali ke sini (mis. /admin-transfer?token=...).
  loginRedirect?: string;
  children: React.ReactNode;
}

// Lapisan pertahanan kedua untuk halaman berbasis role (proxy.ts adalah lapisan pertama).
// proxy.ts hanya memeriksa *keberadaan* cookie — jika sesi kedaluwarsa atau cookie milik
// non-admin, lapisan edge tetap meloloskannya. Komponen ini memeriksa role hasil /auth/me
// dan mengalihkan pengguna yang tidak berhak.
//
// Urutan render:
// 1. Saat loading → tampilkan placeholder kecil agar children tidak sempat berkedip
// 2. Belum ada user → alihkan ke /login?next=<halaman ini>
// 3. Role salah → alihkan ke forbiddenRedirect
// 4. Diizinkan → tampilkan children
export function RequireRole({
  allow,
  forbiddenRedirect = "/welcome",
  loginRedirect,
  children,
}: Props) {
  const router = useRouter();
  const { user, loading } = useAuth();

  useEffect(() => {
    if (loading) return;
    if (!user) {
      const here = typeof window !== "undefined" ? currentNextPath(window.location) : "";
      const target = (loginRedirect ?? loginHref(here)) as Route;
      router.replace(target);
      return;
    }
    if (!user.role || !allow.includes(user.role)) {
      router.replace(forbiddenRedirect as Route);
    }
  }, [loading, user, allow, forbiddenRedirect, loginRedirect, router]);

  if (loading || !user || !user.role || !allow.includes(user.role)) {
    return (
      <div className="bg-muted/40 grid min-h-dvh place-items-center px-4">
        <div className="bg-card w-full max-w-sm rounded-3xl border px-8 py-10 text-center shadow-sm">
          <LogoLockup className="justify-center" markClassName="size-11" />
          <p className="mt-6 text-base font-semibold tracking-tight">Memeriksa akses</p>
          <p className="text-muted-foreground mt-2 text-sm leading-relaxed">
            Mengonfirmasi sesi Anda sebelum halaman ini dibuka.
          </p>
          <div className="bg-muted mx-auto mt-6 h-1 w-28 overflow-hidden rounded-full">
            <div className="bg-primary h-full w-1/2 animate-pulse rounded-full" />
          </div>
        </div>
      </div>
    );
  }
  return <>{children}</>;
}
