import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { LoginForm } from "./login-form";
import { OAuthButtons, OrDivider } from "../google-sign-in-button";
import { AuthStagger } from "../auth-motion";
import { RedirectIfAuthenticated } from "@/components/auth/redirect-if-authenticated";

export const metadata: Metadata = {
  title: "Masuk",
  description: "Masuk ke akun Ruangku kamu.",
  robots: { index: false, follow: false },
};

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <RedirectIfAuthenticated>
        <AuthStagger>
          <div className="space-y-2">
            <h1 className="text-3xl font-semibold tracking-tight">Selamat datang kembali</h1>
            <p className="text-muted-foreground text-sm leading-relaxed">
              Masuk ke aktivitas sekolahmu. Satu akun untuk kelas, kehadiran, dan biaya.
            </p>
          </div>

          <OAuthButtons />
          <OrDivider />

          <LoginForm />

          <p className="border-border/60 text-muted-foreground border-t pt-5 text-sm">
            Belum punya akun?{" "}
            <Link
              href="/signup"
              className="text-foreground font-semibold underline-offset-4 hover:underline"
            >
              Daftar
            </Link>
          </p>
        </AuthStagger>
      </RedirectIfAuthenticated>
    </Suspense>
  );
}
