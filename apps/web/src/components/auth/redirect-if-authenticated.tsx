"use client";

import { useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import type { Route } from "next";
import { useAuth } from "@/providers/auth-provider";
import { safeNextPath } from "@/lib/safe-next";

// Pengaman ganda untuk /login dan /signup: proxy.ts sudah mengalihkan request yang
// sudah login di edge, tetapi itu hanya berjalan jika cookie ruangku_access ada. Jika
// store Zustand tersimpan menampilkan user (mis. setelah reload namun cookie belum
// terbawa), alihkan juga di sisi klien agar tidak terjebak di halaman auth dengan
// kondisi setengah login.
export function RedirectIfAuthenticated({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const params = useSearchParams();
  const { user, loading } = useAuth();

  useEffect(() => {
    if (loading || !user) return;
    const safeNext = safeNextPath(params.get("next"));
    const target = (safeNext ??
      (user.role === "super_admin"
        ? "/platform"
        : user.role === "user"
          ? "/welcome"
          : "/app")) as Route;
    router.replace(target);
  }, [loading, user, router, params]);

  if (!loading && user) {
    return (
      <div className="grid min-h-32 place-items-center">
        <p className="text-muted-foreground text-sm">Mengalihkan...</p>
      </div>
    );
  }
  return <>{children}</>;
}
