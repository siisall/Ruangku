import type { Metadata } from "next";
import { Suspense } from "react";
import { VerifyContent } from "./verify-content";

export const metadata: Metadata = {
  title: "Verifikasi email kamu",
  description: "Konfirmasi alamat email Ruangku kamu.",
  robots: { index: false, follow: false },
};

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={<p className="text-muted-foreground text-sm">Memverifikasi...</p>}>
      <VerifyContent />
    </Suspense>
  );
}
