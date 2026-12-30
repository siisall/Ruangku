import type { Metadata } from "next";
import { Suspense } from "react";
import { ResetPasswordForm } from "./reset-password-form";

export const metadata: Metadata = {
  title: "Atur kata sandi baru",
  description: "Pilih kata sandi baru untuk akun Ruangku kamu.",
  robots: { index: false, follow: false },
};

export default function ResetPasswordPage() {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">Atur kata sandi baru</h1>
        <p className="text-muted-foreground text-sm">
          Pilih kata sandi yang kuat — minimal 8 karakter, terdiri dari huruf besar, huruf kecil,
          dan angka.
        </p>
      </div>
      <Suspense fallback={null}>
        <ResetPasswordForm />
      </Suspense>
    </div>
  );
}
