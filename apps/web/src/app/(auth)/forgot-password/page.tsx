import type { Metadata } from "next";
import Link from "next/link";
import { ForgotPasswordForm } from "./forgot-password-form";

export const metadata: Metadata = {
  title: "Lupa kata sandi",
  description: "Atur ulang kata sandi akun Ruangku kamu.",
  robots: { index: false, follow: false },
};

export default function ForgotPasswordPage() {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">Atur ulang kata sandi</h1>
        <p className="text-muted-foreground text-sm">
          Masukkan email kamu dan kami akan mengirimkan tautan untuk membuat kata sandi baru.
        </p>
      </div>
      <ForgotPasswordForm />
      <p className="text-sm">
        <Link
          href="/login"
          className="text-muted-foreground hover:text-foreground underline-offset-4 hover:underline"
        >
          Kembali ke halaman masuk
        </Link>
      </p>
    </div>
  );
}
